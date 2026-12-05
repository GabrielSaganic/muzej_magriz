// Čitanje sadržaja za javnu stranicu (keširano; osvježava se preko /api/osvjezi).
import { cacheLife, cacheTag } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, type Clanak, type Galerija, type Slika } from "./zajednicko";

export const TAG = "sadrzaj";

function klijent() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
}

export type GalerijaSazetak = Galerija & { naslovna: string | null; naslovnaVelika: string | null; broj: number };
export type ClanakSazetak = Pick<Clanak, "id" | "slug" | "naslov_hr" | "naslov_en" | "naslov_it" | "naslov_de" | "updated_at"> & {
  naslovna: string | null;
};

/** Prva slika u HTML-u članka služi kao naslovna. */
function prvaSlika(html: string): string | null {
  const m = html.match(/<img[^>]+src="([^"]+)"/i);
  return m ? m[1] : null;
}

export async function dohvatiGalerije(): Promise<GalerijaSazetak[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(TAG);
  const sb = klijent();
  if (!sb) return [];
  const { data } = await sb.from("galerije_pregled").select("*").is("izbrisano_at", null).order("redoslijed").order("created_at");
  return (data ?? []).map(({ naslovna_mala, naslovna_velika, ...g }) => ({
    ...g,
    naslovna: naslovna_mala,
    naslovnaVelika: naslovna_velika,
  }));
}

export async function dohvatiClanke(): Promise<ClanakSazetak[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(TAG);
  const sb = klijent();
  if (!sb) return [];
  const { data } = await sb
    .from("clanci")
    .select("id, slug, naslov_hr, naslov_en, naslov_it, naslov_de, sadrzaj_hr, updated_at")
    .eq("objavljeno", true)
    .is("izbrisano_at", null)
    .order("redoslijed")
    .order("created_at", { ascending: false });
  return (data ?? []).map(({ sadrzaj_hr, ...c }) => ({ ...c, naslovna: prvaSlika(sadrzaj_hr) }));
}

export async function dohvatiClanak(slug: string): Promise<Clanak | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(TAG);
  const sb = klijent();
  if (!sb) return null;
  const { data } = await sb
    .from("clanci")
    .select("*")
    .eq("slug", slug)
    .eq("objavljeno", true)
    .is("izbrisano_at", null)
    .maybeSingle();
  return data;
}

export async function dohvatiGaleriju(slug: string): Promise<{ galerija: Galerija; slike: Slika[] } | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(TAG);
  const sb = klijent();
  if (!sb) return null;
  const { data: galerija } = await sb.from("galerije").select("*").eq("slug", slug).is("izbrisano_at", null).maybeSingle();
  if (!galerija) return null;
  // Supabase vraća najviše 1000 redaka odjednom, pa čitamo u dijelovima.
  const slike: Slika[] = [];
  for (let od = 0; ; od += 1000) {
    const { data } = await sb
      .from("slike")
      .select("*")
      .eq("galerija_id", galerija.id)
      .is("izbrisano_at", null)
      .order("redoslijed")
      .order("created_at")
      .range(od, od + 999);
    slike.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return { galerija, slike };
}
