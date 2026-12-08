#!/usr/bin/env node
// Bulk-import images from folders into Supabase.
//
//   import/
//     Stare slike Martinšćice/     ← folder name = page title
//       001.jpg
//       001.txt                     ← image description (optional)
//       description.txt             ← page text (optional)
//
// Usage:
//   npm run import-images -- ./import
//   npm run import-images -- ./import --limit 20   (demo: at most 20 images per page)
//   npm run import-images -- ./import --dry-run    (only print what would happen)
//
// Safe to re-run: images already imported are skipped.
// Originals are NOT uploaded; only a large (2000px) and a thumbnail (500px) WebP.
// Each folder becomes a post on the home page (visible right away).

import { createHash } from "node:crypto";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

const args = process.argv.slice(2);
const rootDir = args.find((a) => !a.startsWith("--"));
const dryRun = args.includes("--dry-run");
const limitIndex = args.indexOf("--limit");
const limit = limitIndex >= 0 ? Number(args[limitIndex + 1]) : Infinity;

if (!rootDir) {
  console.error("Usage: npm run import-images -- <folder> [--limit N] [--dry-run]");
  process.exit(1);
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}
const sb = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
const BUCKET = "images";
const IMAGE_EXT = /\.(jpe?g|png|webp|tiff?|heic|heif)$/i;
const CONCURRENCY = 4;

function slugify(text) {
  return (
    text
      .toLowerCase()
      .replace(/đ/g, "d")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "page"
  );
}

/** Stable storage key per file name, so re-runs can detect already imported images. */
function fileKey(fileName) {
  return createHash("sha1").update(fileName).digest("hex").slice(0, 16);
}

async function readIfExists(p) {
  try {
    return (await readFile(p, "utf8")).trim();
  } catch {
    return "";
  }
}

const escapeHtml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const toHtml = (text) =>
  text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, "<br>")}</p>`)
    .join("");

async function findOrCreatePage(title, description, position) {
  const { data: existing } = await sb.from("pages").select("*").eq("title_hr", title).is("deleted_at", null).maybeSingle();
  if (existing) return existing;
  if (dryRun) return { id: "DRY-RUN", title_hr: title };
  for (let i = 1; i < 50; i++) {
    const slug = i === 1 ? slugify(title) : `${slugify(title)}-${i}`;
    const { data, error } = await sb
      .from("pages")
      .insert({ slug, title_hr: title, content_hr: toHtml(description), position })
      .select()
      .single();
    if (!error) return data;
    if (error.code !== "23505") throw error; // 23505 = unique violation
  }
  throw new Error(`Could not create page ${title}`);
}

async function upload(storagePath, buffer) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { error } = await sb.storage.from(BUCKET).upload(storagePath, buffer, {
      contentType: "image/webp",
      cacheControl: "31536000",
      upsert: true,
    });
    if (!error) return;
    if (attempt === 3) throw error;
    await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
  }
}

async function importImage(page, filePath, position) {
  const input = await readFile(filePath);
  const base = sharp(input, { failOn: "none" }).rotate(); // rotate() applies EXIF orientation
  const large = await base
    .clone()
    .resize(2000, 2000, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });
  const thumb = await base.clone().resize(500, 500, { fit: "inside", withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();

  const key = fileKey(path.basename(filePath));
  const largePath = `pages/${page.id}/${key}.webp`;
  const thumbPath = `pages/${page.id}/${key}_thumb.webp`;
  const description = await readIfExists(filePath.replace(/\.[^.]+$/, ".txt"));

  await upload(largePath, large.data);
  await upload(thumbPath, thumb);
  const { error } = await sb.from("images").insert({
    page_id: page.id,
    path: largePath,
    thumb_path: thumbPath,
    width: large.info.width,
    height: large.info.height,
    description_hr: description,
    position,
  });
  if (error) throw error;
  return large.data.length + thumb.length;
}

async function main() {
  const folders = (await readdir(rootDir, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name);
  folders.sort((a, b) => a.localeCompare(b, "hr"));
  let totalBytes = 0;
  let imported = 0;
  let skipped = 0;
  const errors = [];

  for (const [pageIndex, folder] of folders.entries()) {
    const dir = path.join(rootDir, folder);
    const description = await readIfExists(path.join(dir, "description.txt"));
    const files = (await readdir(dir))
      .filter((f) => IMAGE_EXT.test(f))
      .sort((a, b) => a.localeCompare(b, "hr", { numeric: true }))
      .slice(0, limit);

    const page = await findOrCreatePage(folder, description, pageIndex);
    console.log(`\n📁 ${folder}: ${files.length} images`);
    if (dryRun) continue;

    const { data: existing } = await sb.from("images").select("path").eq("page_id", page.id).limit(10000);
    const alreadyImported = new Set((existing ?? []).map((img) => img.path));

    let next = 0;
    const worker = async () => {
      while (next < files.length) {
        const i = next++;
        const file = files[i];
        if (alreadyImported.has(`pages/${page.id}/${fileKey(file)}.webp`)) {
          skipped++;
          continue;
        }
        try {
          const originalSize = (await stat(path.join(dir, file))).size;
          const bytes = await importImage(page, path.join(dir, file), i);
          totalBytes += bytes;
          imported++;
          console.log(`  ✓ ${file}  (${(originalSize / 1e6).toFixed(1)} MB → ${(bytes / 1e3).toFixed(0)} KB)`);
        } catch (e) {
          errors.push(`${folder}/${file}: ${e.message}`);
          console.log(`  ✗ ${file}: ${e.message}`);
        }
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  }

  console.log(`\nDone. Imported ${imported} images (${(totalBytes / 1e6).toFixed(0)} MB), skipped ${skipped}.`);
  if (errors.length) console.log(`Errors (${errors.length}):\n  ${errors.join("\n  ")}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
