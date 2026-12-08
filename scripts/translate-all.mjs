#!/usr/bin/env node
// Translate all content that has no translation yet (posts, galleries, picture descriptions) with DeepL.
// Normally translation happens when the editor clicks "💾 Spremi"; this is for content written before that.
//
//   npm run translate-all -- --dry-run   only show what would be translated and how many characters
//   npm run translate-all                translate what is missing
//   npm run translate-all -- --all       translate everything again (overwrites existing translations)
//
// Rows with translation_locked = true (fixed by hand) are never touched.

import { createClient } from "@supabase/supabase-js";
import { protectNames, restoreNames } from "../src/lib/protected-names.mjs";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const redoAll = args.includes("--all");

const { NEXT_PUBLIC_SUPABASE_URL: URL, SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY, DEEPL_API_KEY: DEEPL_KEY } = process.env;
if (!URL || !SERVICE_KEY) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}
if (!DEEPL_KEY && !dryRun) {
  console.error("Missing DEEPL_API_KEY in .env.local");
  process.exit(1);
}
const sb = createClient(URL, SERVICE_KEY, { auth: { persistSession: false } });

const TARGETS = { en: "EN-GB", it: "IT", de: "DE" };
// [table, field, isHtml] — the same fields as /api/revalidate
const FIELDS = [
  ["pages", "title", false],
  ["pages", "content", true],
  ["images", "description", false],
];
const BATCH = 40; // DeepL accepts up to 50 texts per request
const PAGE_SIZE = 1000;

async function allRows(table) {
  const rows = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await sb
      .from(table)
      .select("*")
      .eq("translation_locked", false)
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
}

async function deepl(texts, lang, html) {
  const endpoint = DEEPL_KEY.endsWith(":fx") ? "https://api-free.deepl.com/v2/translate" : "https://api.deepl.com/v2/translate";
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { Authorization: `DeepL-Auth-Key ${DEEPL_KEY}`, "Content-Type": "application/json" },
    // always HTML, so protected names can be marked translate="no"
    body: JSON.stringify({
      text: texts.map((t) => protectNames(t, html)),
      source_lang: "HR",
      target_lang: TARGETS[lang],
      tag_handling: "html",
    }),
  });
  if (!res.ok) throw new Error(`DeepL ${res.status}: ${await res.text()}`);
  return (await res.json()).translations.map((t) => restoreNames(t.text, html));
}

const rowsByTable = { pages: await allRows("pages"), images: await allRows("images") };
let totalChars = 0;
let totalTexts = 0;

for (const [table, field, html] of FIELDS) {
  for (const lang of Object.keys(TARGETS)) {
    const todo = rowsByTable[table].filter((r) => {
      const source = (r[`${field}_hr`] ?? "").trim();
      const target = (r[`${field}_${lang}`] ?? "").trim();
      return source && (redoAll || !target);
    });
    if (!todo.length) continue;
    const chars = todo.reduce((n, r) => n + r[`${field}_hr`].length, 0);
    totalChars += chars;
    totalTexts += todo.length;
    console.log(`${table}.${field} → ${lang}: ${todo.length} (${chars} characters)`);
    if (dryRun) {
      for (const r of todo.slice(0, 5))
        console.log(
          `   · ${r[`${field}_hr`]
            .replace(/<[^>]+>/g, " ")
            .trim()
            .slice(0, 70)}`,
        );
      continue;
    }
    for (let i = 0; i < todo.length; i += BATCH) {
      const batch = todo.slice(i, i + BATCH);
      const translated = await deepl(
        batch.map((r) => r[`${field}_hr`]),
        lang,
        html,
      );
      for (const [k, row] of batch.entries()) {
        const { error } = await sb
          .from(table)
          .update({ [`${field}_${lang}`]: translated[k] })
          .eq("id", row.id);
        if (error) throw error;
        row[`${field}_${lang}`] = translated[k];
      }
    }
  }
}

console.log(
  `\n${dryRun ? "Would translate" : "Translated"} ${totalTexts} texts, ${totalChars} characters (DeepL Free: 500,000 per month).`,
);
if (!dryRun && totalTexts) console.log("Restart `npm run dev` (or click 💾 Spremi on the site) to see the translations.");
