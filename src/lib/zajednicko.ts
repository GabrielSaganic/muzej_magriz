// Dijeljeno između servera i preglednika.

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const BUCKET = "slike";

export function urlSlike(putanja: string): string {
  return `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${putanja}`;
}

/** "Stare slike Martinšćice" → "stare-slike-martinscice" */
export function napraviSlug(tekst: string): string {
  const s = tekst
    .toLowerCase()
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return s || "bez-naslova";
}

export type Galerija = {
  id: string;
  slug: string;
  naziv_hr: string;
  naziv_en: string | null;
  naziv_it: string | null;
  naziv_de: string | null;
  opis_hr: string;
  opis_en: string | null;
  opis_it: string | null;
  opis_de: string | null;
  redoslijed: number;
  izbrisano_at: string | null;
};

export type Slika = {
  id: string;
  galerija_id: string;
  putanja: string;
  putanja_mala: string;
  sirina: number | null;
  visina: number | null;
  opis_hr: string;
  opis_en: string | null;
  opis_it: string | null;
  opis_de: string | null;
  redoslijed: number;
  izbrisano_at: string | null;
};

export type Clanak = {
  id: string;
  slug: string;
  naslov_hr: string;
  naslov_en: string | null;
  naslov_it: string | null;
  naslov_de: string | null;
  sadrzaj_hr: string;
  sadrzaj_en: string | null;
  sadrzaj_it: string | null;
  sadrzaj_de: string | null;
  objavljeno: boolean;
  redoslijed: number;
  izbrisano_at: string | null;
  updated_at: string;
};
