"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useRef, useState } from "react";
import { BUCKET, SUPABASE_ANON_KEY, SUPABASE_URL, napraviSlug, urlSlike } from "./zajednicko";

let _sb: SupabaseClient | null = null;
export function sb(): SupabaseClient {
  if (!_sb) {
    _sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: "magriz-prijava" },
    });
  }
  return _sb;
}

/** Javi serveru da osvježi stranicu; po želji i prevedi zapis. */
export async function osvjezi(prevedi?: { tablica: "clanci" | "galerije" | "slike"; id: string }) {
  const { data } = await sb().auth.getSession();
  const token = data.session?.access_token;
  if (!token) return;
  try {
    await fetch("/api/osvjezi", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ prevedi }),
      keepalive: true,
    });
  } catch {
    // nije kritično: stranica se ionako osvježi sama za par sati
  }
}

/** Umetni red s jedinstvenim slugom (doda -2, -3… ako već postoji). */
export async function umetniSaSlugom<T>(tablica: string, naziv: string, ostalo: Record<string, unknown>): Promise<T> {
  const osnova = napraviSlug(naziv);
  for (let i = 1; i < 50; i++) {
    const slug = i === 1 ? osnova : `${osnova}-${i}`;
    const { data, error } = await sb()
      .from(tablica)
      .insert({ slug, ...ostalo })
      .select()
      .single();
    if (!error) return data as T;
    if (error.code !== "23505") throw error;
  }
  throw new Error("Nije moguće napraviti jedinstvenu adresu");
}

// ─── Slike ────────────────────────────────────────────────────────────────

type Smanjena = { blob: Blob; sirina: number; visina: number; ekstenzija: string };

async function smanji(izvor: ImageBitmap, maks: number, kvaliteta: number): Promise<Smanjena> {
  const omjer = Math.min(1, maks / Math.max(izvor.width, izvor.height));
  const sirina = Math.round(izvor.width * omjer);
  const visina = Math.round(izvor.height * omjer);
  const platno = document.createElement("canvas");
  platno.width = sirina;
  platno.height = visina;
  const ctx = platno.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(izvor, 0, 0, sirina, visina);
  const uBlob = (tip: string) => new Promise<Blob | null>((r) => platno.toBlob(r, tip, kvaliteta));
  let blob = await uBlob("image/webp");
  // Stariji Safari ne zna spremiti WebP pa vrati PNG; tada koristi JPEG.
  if (!blob || blob.type !== "image/webp") {
    blob = await uBlob("image/jpeg");
    if (!blob) throw new Error("Slika se ne može obraditi");
    return { blob, sirina, visina, ekstenzija: "jpg" };
  }
  return { blob, sirina, visina, ekstenzija: "webp" };
}

async function otvoriSliku(datoteka: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(datoteka, { imageOrientation: "from-image" });
  } catch {
    const ime = datoteka.name.toLowerCase();
    if (ime.endsWith(".heic") || ime.endsWith(".heif")) {
      throw new Error("Ova slika je u iPhone formatu (HEIC) koji ovaj preglednik ne može otvoriti. Pokušajte iz Safarija.");
    }
    throw new Error("Ova datoteka nije slika ili je oštećena.");
  }
}

async function posalji(putanja: string, blob: Blob) {
  let zadnja: unknown;
  for (let pokusaj = 0; pokusaj < 4; pokusaj++) {
    const { error } = await sb().storage.from(BUCKET).upload(putanja, blob, {
      contentType: blob.type,
      cacheControl: "31536000",
      upsert: true,
    });
    if (!error) return;
    zadnja = error;
    await new Promise((r) => setTimeout(r, 1500 * (pokusaj + 1)));
  }
  throw new Error(`Slanje nije uspjelo (${zadnja instanceof Error ? zadnja.message : "veza"})`);
}

/** Smanji i pošalji sliku za galeriju: velika (2000px) + mala (500px). */
export async function posaljiSlikuGalerije(galerijaId: string, datoteka: File) {
  const bmp = await otvoriSliku(datoteka);
  const velika = await smanji(bmp, 2000, 0.85);
  const mala = await smanji(bmp, 500, 0.8);
  bmp.close();
  const id = crypto.randomUUID();
  const putanja = `galerije/${galerijaId}/${id}.${velika.ekstenzija}`;
  const putanjaMala = `galerije/${galerijaId}/${id}_mala.${mala.ekstenzija}`;
  await posalji(putanja, velika.blob);
  await posalji(putanjaMala, mala.blob);
  return { putanja, putanja_mala: putanjaMala, sirina: velika.sirina, visina: velika.visina };
}

/** Smanji i pošalji sliku koja ide u tekst članka; vrati javni URL. */
export async function posaljiSlikuClanka(clanakId: string, datoteka: File): Promise<string> {
  const bmp = await otvoriSliku(datoteka);
  const s = await smanji(bmp, 1600, 0.85);
  bmp.close();
  const putanja = `clanci/${clanakId}/${crypto.randomUUID()}.${s.ekstenzija}`;
  await posalji(putanja, s.blob);
  return urlSlike(putanja);
}

// ─── Automatsko spremanje ────────────────────────────────────────────────────

export type Stanje = "spremljeno" | "ceka" | "sprema" | "greska";

/**
 * Sprema vrijednost sama nakon kratke pauze u pisanju.
 * Prilikom izlaska s ekrana sprema odmah ono što još nije spremljeno.
 */
export function useAutoSpremanje<T>(vrijednost: T, spremi: (v: T) => Promise<void>, kasnjenje = 1200): Stanje {
  const [stanje, setStanje] = useState<Stanje>("spremljeno");
  const prva = useRef(true);
  const naCekanju = useRef<T | null>(null);
  const spremiRef = useRef(spremi);
  useEffect(() => {
    spremiRef.current = spremi;
  });

  useEffect(() => {
    if (prva.current) {
      prva.current = false;
      return;
    }
    naCekanju.current = vrijednost;
    setStanje("ceka");
    const t = setTimeout(async () => {
      naCekanju.current = null;
      setStanje("sprema");
      try {
        await spremiRef.current(vrijednost);
        setStanje("spremljeno");
      } catch (e) {
        console.error(e);
        setStanje("greska");
      }
    }, kasnjenje);
    return () => clearTimeout(t);
  }, [vrijednost, kasnjenje]);

  // spremi ono što je ostalo kad se ekran zatvori
  useEffect(
    () => () => {
      if (naCekanju.current !== null) void spremiRef.current(naCekanju.current);
    },
    [],
  );

  // upozori ako netko zatvori karticu prije spremanja
  useEffect(() => {
    const upozori = (e: BeforeUnloadEvent) => {
      if (naCekanju.current !== null) e.preventDefault();
    };
    window.addEventListener("beforeunload", upozori);
    return () => window.removeEventListener("beforeunload", upozori);
  }, []);

  return stanje;
}

/**
 * Tekstualno polje koje se samo sprema i prevodi tek kad urednik ode iz polja
 * (da se ne troši prijevod dok još piše).
 */
export function usePolje(
  pocetno: string,
  spremi: (v: string) => Promise<void>,
  prijevod: { tablica: "clanci" | "galerije" | "slike"; id: string },
) {
  const [vrijednost, setVrijednost] = useState(pocetno);
  const fokus = useRef(false);
  const nepreveden = useRef(false);
  const stanjeRef = useRef<Stanje>("spremljeno");
  const prijevodRef = useRef(prijevod);
  useEffect(() => {
    prijevodRef.current = prijevod;
  });

  const stanje = useAutoSpremanje(vrijednost, async (v) => {
    await spremi(v);
    if (fokus.current) {
      nepreveden.current = true;
      void osvjezi();
    } else {
      nepreveden.current = false;
      void osvjezi(prijevodRef.current);
    }
  });
  useEffect(() => {
    stanjeRef.current = stanje;
  }, [stanje]);

  return {
    vrijednost,
    stanje,
    onChange: (e: { target: { value: string } }) => setVrijednost(e.target.value),
    onFocus: () => {
      fokus.current = true;
    },
    onBlur: () => {
      fokus.current = false;
      if (nepreveden.current && stanjeRef.current === "spremljeno") {
        nepreveden.current = false;
        void osvjezi(prijevodRef.current);
      }
    },
  };
}
