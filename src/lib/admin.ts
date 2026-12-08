"use client";
// Browser-only helpers for editing. Loaded only after an editor has signed in,
// so ordinary visitors never download this code.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { AUTH_STORAGE_KEY, BUCKET, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, slugify } from "./shared";

export type DirtyRow = { table: "pages" | "images"; id: string };

let _client: SupabaseClient | null = null;
export function supabase(): SupabaseClient {
  if (!_client) {
    _client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: AUTH_STORAGE_KEY },
    });
  }
  return _client;
}

export async function isAdmin(): Promise<boolean> {
  const { data: session } = await supabase().auth.getSession();
  if (!session.session) return false;
  const { data } = await supabase().rpc("is_admin");
  return Boolean(data);
}

/** Ask the server to refresh the public site and, optionally, translate changed rows. */
export async function revalidate(translate: DirtyRow[] = []) {
  const { data } = await supabase().auth.getSession();
  const token = data.session?.access_token;
  if (!token) return;
  try {
    await fetch("/api/revalidate", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ translate }),
      keepalive: true,
    });
  } catch {
    // not critical: cached pages expire on their own within hours
  }
}

/** Throw Supabase errors so callers can use try/catch. */
export async function check<T>(query: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

/** Insert a row with a unique slug (appends -2, -3… on conflict). */
export async function insertWithSlug<T>(table: string, title: string, values: Record<string, unknown>): Promise<T> {
  const base = slugify(title);
  for (let i = 1; i < 50; i++) {
    const slug = i === 1 ? base : `${base}-${i}`;
    const { data, error } = await supabase()
      .from(table)
      .insert({ slug, ...values })
      .select()
      .single();
    if (!error) return data as T;
    if (error.code !== "23505") throw error; // 23505 = unique violation
  }
  throw new Error("Could not create a unique slug");
}

/**
 * Move an item one step and persist the new order.
 * Only rows whose position actually changed are updated.
 */
export async function moveItem<T extends { id: string; position: number }>(
  table: string,
  items: T[],
  index: number,
  direction: -1 | 1,
): Promise<T[]> {
  const target = index + direction;
  if (target < 0 || target >= items.length) return items;
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  const changed = next.map((item, i) => ({ item, i })).filter(({ item, i }) => item.position !== i);
  await Promise.all(changed.map(({ item, i }) => check(supabase().from(table).update({ position: i }).eq("id", item.id))));
  return next.map((item, i) => ({ ...item, position: i }));
}

// ─── Images ─────────────────────────────────────────────────────────────────

type Resized = { blob: Blob; width: number; height: number; ext: string };

async function resize(source: ImageBitmap, maxSize: number, quality: number): Promise<Resized> {
  const scale = Math.min(1, maxSize / Math.max(source.width, source.height));
  const width = Math.round(source.width * scale);
  const height = Math.round(source.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, width, height);
  const toBlob = (type: string) => new Promise<Blob | null>((r) => canvas.toBlob(r, type, quality));
  let blob = await toBlob("image/webp");
  // Older Safari cannot encode WebP and silently returns PNG; use JPEG instead.
  if (!blob || blob.type !== "image/webp") {
    blob = await toBlob("image/jpeg");
    if (!blob) throw new Error("Slika se ne može obraditi");
    return { blob, width, height, ext: "jpg" };
  }
  return { blob, width, height, ext: "webp" };
}

async function decode(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    const name = file.name.toLowerCase();
    if (name.endsWith(".heic") || name.endsWith(".heif")) {
      throw new Error("Ova slika je u iPhone formatu (HEIC) koji ovaj preglednik ne može otvoriti. Pokušajte iz Safarija.");
    }
    throw new Error("Ova datoteka nije slika ili je oštećena.");
  }
}

async function upload(path: string, blob: Blob) {
  let lastError: unknown;
  for (let attempt = 0; attempt < 4; attempt++) {
    const { error } = await supabase().storage.from(BUCKET).upload(path, blob, {
      contentType: blob.type,
      cacheControl: "31536000",
      // every file gets a new random name; overwriting would also need a SELECT policy on storage
      upsert: false,
    });
    if (!error) return;
    lastError = error;
    await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
  }
  throw new Error(`Slanje nije uspjelo (${lastError instanceof Error ? lastError.message : "veza"})`);
}

/** Resize and upload a page image: large (2000px) + thumbnail (500px). */
export async function uploadPageImage(pageId: string, file: File) {
  const bitmap = await decode(file);
  const large = await resize(bitmap, 2000, 0.85);
  const thumb = await resize(bitmap, 500, 0.8);
  bitmap.close();
  const id = crypto.randomUUID();
  const path = `pages/${pageId}/${id}.${large.ext}`;
  const thumbPath = `pages/${pageId}/${id}_thumb.${thumb.ext}`;
  await upload(path, large.blob);
  await upload(thumbPath, thumb.blob);
  return { path, thumb_path: thumbPath, width: large.width, height: large.height };
}
