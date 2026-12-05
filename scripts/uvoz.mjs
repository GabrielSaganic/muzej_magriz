#!/usr/bin/env node
// Uvoz slika iz mapa u Supabase.
//
//   uvoz/
//     Stare slike Martinšćice/     ← ime mape = ime galerije
//       001.jpg
//       001.txt                     ← opis slike (nije obavezno)
//       opis.txt                    ← opis galerije (nije obavezno)
//
// Pokretanje:
//   node --env-file=.env.local scripts/uvoz.mjs ./uvoz
//   node --env-file=.env.local scripts/uvoz.mjs ./uvoz --limit 20   (za demo: najviše 20 slika po galeriji)
//   node --env-file=.env.local scripts/uvoz.mjs ./uvoz --suho       (samo ispiši što bi napravio)
//
// Može se pokretati više puta: već uvezene slike se preskaču.
// Originali se NE šalju; šalju se velika (2000px) i mala (500px) WebP verzija.

import { createHash } from "node:crypto";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

const argumenti = process.argv.slice(2);
const mapa = argumenti.find((a) => !a.startsWith("--"));
const suho = argumenti.includes("--suho");
const limitIdx = argumenti.indexOf("--limit");
const limit = limitIdx >= 0 ? Number(argumenti[limitIdx + 1]) : Infinity;

if (!mapa) {
  console.error("Upotreba: node --env-file=.env.local scripts/uvoz.mjs <mapa> [--limit N] [--suho]");
  process.exit(1);
}

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KLJUC = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL || !KLJUC) {
  console.error("Nedostaje NEXT_PUBLIC_SUPABASE_URL ili SUPABASE_SERVICE_ROLE_KEY u .env.local");
  process.exit(1);
}
const sb = createClient(URL, KLJUC, { auth: { persistSession: false } });
const BUCKET = "slike";
const SLIKE = /\.(jpe?g|png|webp|tiff?|heic|heif)$/i;

function slug(t) {
  return (
    t
      .toLowerCase()
      .replace(/đ/g, "d")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "galerija"
  );
}

async function procitajAkoPostoji(p) {
  try {
    return (await readFile(p, "utf8")).trim();
  } catch {
    return "";
  }
}

async function nadjiIliNapraviGaleriju(naziv, opis, redoslijed) {
  const { data: postojeca } = await sb.from("galerije").select("*").eq("naziv_hr", naziv).is("izbrisano_at", null).maybeSingle();
  if (postojeca) return postojeca;
  if (suho) return { id: "SUHO", naziv_hr: naziv };
  for (let i = 1; i < 50; i++) {
    const s = i === 1 ? slug(naziv) : `${slug(naziv)}-${i}`;
    const { data, error } = await sb.from("galerije").insert({ slug: s, naziv_hr: naziv, opis_hr: opis, redoslijed }).select().single();
    if (!error) return data;
    if (error.code !== "23505") throw error;
  }
  throw new Error(`Ne mogu napraviti galeriju ${naziv}`);
}

async function posalji(putanja, buffer) {
  for (let pokusaj = 0; pokusaj < 4; pokusaj++) {
    const { error } = await sb.storage.from(BUCKET).upload(putanja, buffer, {
      contentType: "image/webp",
      cacheControl: "31536000",
      upsert: true,
    });
    if (!error) return;
    if (pokusaj === 3) throw error;
    await new Promise((r) => setTimeout(r, 2000 * (pokusaj + 1)));
  }
}

async function obradiSliku(galerija, datoteka, redoslijed) {
  const ulaz = await readFile(datoteka);
  const baza = sharp(ulaz, { failOn: "none" }).rotate();
  const velika = await baza
    .clone()
    .resize(2000, 2000, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });
  const mala = await baza.clone().resize(500, 500, { fit: "inside", withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();

  const kljuc = createHash("sha1").update(path.basename(datoteka)).digest("hex").slice(0, 16);
  const putanja = `galerije/${galerija.id}/${kljuc}.webp`;
  const putanjaMala = `galerije/${galerija.id}/${kljuc}_mala.webp`;
  const opis = await procitajAkoPostoji(datoteka.replace(/\.[^.]+$/, ".txt"));

  await posalji(putanja, velika.data);
  await posalji(putanjaMala, mala);
  const { error } = await sb.from("slike").insert({
    galerija_id: galerija.id,
    putanja,
    putanja_mala: putanjaMala,
    sirina: velika.info.width,
    visina: velika.info.height,
    opis_hr: opis,
    redoslijed,
  });
  if (error) throw error;
  return velika.data.length + mala.length;
}

async function main() {
  const podmape = (await readdir(mapa, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name);
  podmape.sort((a, b) => a.localeCompare(b, "hr"));
  let ukupnoBajtova = 0;
  let ukupnoSlika = 0;
  let preskoceno = 0;
  const greske = [];

  for (const [gi, ime] of podmape.entries()) {
    const dir = path.join(mapa, ime);
    const opis = await procitajAkoPostoji(path.join(dir, "opis.txt"));
    const datoteke = (await readdir(dir))
      .filter((f) => SLIKE.test(f))
      .sort((a, b) => a.localeCompare(b, "hr", { numeric: true }))
      .slice(0, limit);

    const galerija = await nadjiIliNapraviGaleriju(ime, opis, gi);
    console.log(`\n📁 ${ime}: ${datoteke.length} slika`);
    if (suho) continue;

    const { data: postojece } = await sb.from("slike").select("putanja").eq("galerija_id", galerija.id).limit(10000);
    const vec = new Set((postojece ?? []).map((s) => s.putanja));

    let sljedeca = 0;
    const radnik = async () => {
      while (sljedeca < datoteke.length) {
        const i = sljedeca++;
        const f = datoteke[i];
        const kljuc = createHash("sha1").update(f).digest("hex").slice(0, 16);
        if (vec.has(`galerije/${galerija.id}/${kljuc}.webp`)) {
          preskoceno++;
          continue;
        }
        try {
          const vel = (await stat(path.join(dir, f))).size;
          const b = await obradiSliku(galerija, path.join(dir, f), i);
          ukupnoBajtova += b;
          ukupnoSlika++;
          console.log(`  ✓ ${f}  (${(vel / 1e6).toFixed(1)} MB → ${(b / 1e3).toFixed(0)} KB)`);
        } catch (e) {
          greske.push(`${ime}/${f}: ${e.message}`);
          console.log(`  ✗ ${f}: ${e.message}`);
        }
      }
    };
    await Promise.all([radnik(), radnik(), radnik(), radnik()]);
  }

  console.log(`\nGotovo. Uvezeno ${ukupnoSlika} slika (${(ukupnoBajtova / 1e6).toFixed(0)} MB), preskočeno ${preskoceno}.`);
  if (greske.length) console.log(`Greške (${greske.length}):\n  ${greske.join("\n  ")}`);
  if (!suho && ukupnoSlika > 0) console.log("Javna stranica će prikazati nove slike nakon sljedećeg spremanja u adminu ili za nekoliko sati.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
