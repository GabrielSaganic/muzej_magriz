// Strojni prijevod (DeepL). Bez DEEPL_API_KEY prijevod se preskače i
// stranica prikazuje hrvatski tekst na svim jezicima.

const CILJ = { en: "EN-GB", it: "IT", de: "DE" } as const;
export type CiljniJezik = keyof typeof CILJ;

export function prijevodUkljucen(): boolean {
  return Boolean(process.env.DEEPL_API_KEY);
}

/** Prevedi više tekstova s hrvatskog na jedan jezik. Prazni tekstovi ostaju prazni. */
export async function prevedi(tekstovi: string[], jezik: CiljniJezik, html = false): Promise<string[]> {
  const kljuc = process.env.DEEPL_API_KEY;
  if (!kljuc) throw new Error("DEEPL_API_KEY nije postavljen");
  const neprazni = tekstovi.map((t, i) => [t, i] as const).filter(([t]) => t.trim());
  const rezultat = tekstovi.map(() => "");
  if (neprazni.length === 0) return rezultat;

  const url = kljuc.endsWith(":fx") ? "https://api-free.deepl.com/v2/translate" : "https://api.deepl.com/v2/translate";
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `DeepL-Auth-Key ${kljuc}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      text: neprazni.map(([t]) => t),
      source_lang: "HR",
      target_lang: CILJ[jezik],
      ...(html ? { tag_handling: "html" } : {}),
    }),
  });
  if (!res.ok) throw new Error(`DeepL ${res.status}: ${await res.text()}`);
  const json = (await res.json()) as { translations: { text: string }[] };
  neprazni.forEach(([, i], k) => (rezultat[i] = json.translations[k].text));
  return rezultat;
}
