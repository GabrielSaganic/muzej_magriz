// Machine translation via DeepL. Without DEEPL_API_KEY translation is skipped
// and the site shows Croatian text in every language.

import { protectNames, restoreNames } from "./protected-names.mjs";

const DEEPL_TARGETS = { en: "EN-GB", it: "IT", de: "DE" } as const;
export type TargetLang = keyof typeof DEEPL_TARGETS;
export const TARGET_LANGS = Object.keys(DEEPL_TARGETS) as TargetLang[];

export function translationEnabled(): boolean {
  return Boolean(process.env.DEEPL_API_KEY);
}

/** Translate several Croatian texts into one language. Empty inputs stay empty. */
export async function translate(texts: string[], lang: TargetLang, html = false): Promise<string[]> {
  const key = process.env.DEEPL_API_KEY;
  if (!key) throw new Error("DEEPL_API_KEY is not set");
  const nonEmpty = texts.map((t, i) => [t, i] as const).filter(([t]) => t.trim());
  const result = texts.map(() => "");
  if (nonEmpty.length === 0) return result;

  const url = key.endsWith(":fx") ? "https://api-free.deepl.com/v2/translate" : "https://api.deepl.com/v2/translate";
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `DeepL-Auth-Key ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      // always sent as HTML so protected names can be marked translate="no"
      text: nonEmpty.map(([t]) => protectNames(t, html)),
      source_lang: "HR",
      target_lang: DEEPL_TARGETS[lang],
      tag_handling: "html",
    }),
  });
  if (!res.ok) throw new Error(`DeepL ${res.status}: ${await res.text()}`);
  const json = (await res.json()) as { translations: { text: string }[] };
  nonEmpty.forEach(([, i], k) => (result[i] = restoreNames(json.translations[k].text, html)));
  return result;
}
