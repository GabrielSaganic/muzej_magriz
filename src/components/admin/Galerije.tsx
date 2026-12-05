"use client";

import { useEffect, useRef, useState } from "react";
import { osvjezi, posaljiSlikuGalerije, sb, umetniSaSlugom, usePolje } from "@/lib/admin";
import { urlSlike, type Galerija, type Slika } from "@/lib/zajednicko";
import { Natrag, Pokazatelj, idi } from "./Dijelovi";
import { premjesti } from "./redoslijed";

type GalerijaRed = Galerija & { naslovna_mala: string | null; broj: number };

// ─── Popis ──────────────────────────────────────────────────────────────────
export function GalerijePopis() {
  const [galerije, setGalerije] = useState<GalerijaRed[] | null>(null);

  useEffect(() => {
    sb()
      .from("galerije_pregled")
      .select("*")
      .is("izbrisano_at", null)
      .order("redoslijed")
      .order("created_at")
      .then(({ data }) => setGalerije(data ?? []));
  }, []);

  async function pomakni(i: number, smjer: -1 | 1) {
    if (!galerije) return;
    setGalerije(await premjesti("galerije", galerije, i, smjer));
    void osvjezi();
  }

  return (
    <>
      <Natrag na="" tekst="Početni ekran" />
      <h1>Galerije slika</h1>
      <button className="gumb-veliki zeleni" onClick={() => idi("nova-galerija")}>
        <span>➕</span> Nova galerija
      </button>
      {galerije === null && <p className="velik-tekst">Učitavanje…</p>}
      {galerije?.length === 0 && <p className="velik-tekst">Još nema galerija.</p>}
      <ul className="popis">
        {galerije?.map((g, i) => (
          <li key={g.id} className="redak">
            <div className="redak-strelice">
              <button disabled={i === 0} onClick={() => pomakni(i, -1)} aria-label="Pomakni gore">
                ⬆
              </button>
              <button disabled={i === galerije.length - 1} onClick={() => pomakni(i, 1)} aria-label="Pomakni dolje">
                ⬇
              </button>
            </div>
            {g.naslovna_mala ? (
              <img className="redak-slika" src={urlSlike(g.naslovna_mala)} alt="" />
            ) : (
              <span className="redak-slika prazna">🖼️</span>
            )}
            <div className="redak-tekst">
              <strong>{g.naziv_hr}</strong>
              <span>{g.broj} slika</span>
            </div>
            <button className="gumb" onClick={() => idi(`galerija/${g.id}`)}>
              ✏️ Otvori
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

// ─── Nova galerija ───────────────────────────────────────────────────────────
export function NovaGalerija() {
  const [naziv, setNaziv] = useState("");
  const [radi, setRadi] = useState(false);
  const [greska, setGreska] = useState("");

  async function napravi(e: React.FormEvent) {
    e.preventDefault();
    if (!naziv.trim()) return;
    setRadi(true);
    try {
      const { data: zadnji } = await sb()
        .from("galerije")
        .select("redoslijed")
        .order("redoslijed", { ascending: false })
        .limit(1);
      const g = await umetniSaSlugom<Galerija>("galerije", naziv, {
        naziv_hr: naziv.trim(),
        redoslijed: (zadnji?.[0]?.redoslijed ?? 0) + 1,
      });
      void osvjezi({ tablica: "galerije", id: g.id });
      idi(`galerija/${g.id}`);
    } catch {
      setGreska("Nešto nije u redu. Provjerite internet i pokušajte ponovno.");
      setRadi(false);
    }
  }

  return (
    <>
      <Natrag na="galerije" tekst="Sve galerije" />
      <h1>Nova galerija</h1>
      <form onSubmit={napravi} className="obrazac">
        <label>
          Kako se zove galerija?
          <input value={naziv} onChange={(e) => setNaziv(e.target.value)} autoFocus placeholder="npr. Stare slike Martinšćice" />
        </label>
        {greska && <p className="poruka-greska">{greska}</p>}
        <button className="gumb glavni" disabled={radi || !naziv.trim()}>
          Dalje →
        </button>
      </form>
    </>
  );
}

// ─── Uređivanje galerije ──────────────────────────────────────────────────────
export function GalerijaUredi({ id }: { id: string }) {
  const [galerija, setGalerija] = useState<Galerija | null | undefined>(undefined);
  const [slike, setSlike] = useState<Slika[]>([]);

  useEffect(() => {
    (async () => {
      const { data: g } = await sb().from("galerije").select("*").eq("id", id).maybeSingle();
      const sve: Slika[] = [];
      for (let od = 0; g; od += 1000) {
        const { data } = await sb()
          .from("slike")
          .select("*")
          .eq("galerija_id", id)
          .is("izbrisano_at", null)
          .order("redoslijed")
          .order("created_at")
          .range(od, od + 999);
        sve.push(...(data ?? []));
        if (!data || data.length < 1000) break;
      }
      setSlike(sve);
      setGalerija(g);
    })();
  }, [id]);

  if (galerija === undefined) return <p className="velik-tekst">Učitavanje…</p>;
  if (galerija === null)
    return (
      <>
        <Natrag na="galerije" />
        <p className="velik-tekst">Galerija nije pronađena.</p>
      </>
    );
  return <GalerijaObrazac galerija={galerija} slike={slike} setSlike={setSlike} />;
}

type Slanje = { ime: string; stanje: "ceka" | "salje" | "gotovo" | "greska"; poruka?: string };

function GalerijaObrazac({
  galerija,
  slike,
  setSlike,
}: {
  galerija: Galerija;
  slike: Slika[];
  setSlike: React.Dispatch<React.SetStateAction<Slika[]>>;
}) {
  const id = galerija.id;
  const naziv = usePolje(
    galerija.naziv_hr,
    async (v) => {
      const { error } = await sb().from("galerije").update({ naziv_hr: v }).eq("id", id);
      if (error) throw error;
    },
    { tablica: "galerije", id },
  );
  const opis = usePolje(
    galerija.opis_hr,
    async (v) => {
      const { error } = await sb().from("galerije").update({ opis_hr: v }).eq("id", id);
      if (error) throw error;
    },
    { tablica: "galerije", id },
  );

  const [red, setRed] = useState<Slanje[]>([]);
  const salje = red.some((s) => s.stanje === "ceka" || s.stanje === "salje");
  const odabir = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!salje) return;
    const upozori = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", upozori);
    return () => window.removeEventListener("beforeunload", upozori);
  }, [salje]);

  async function dodaj(datoteke: File[]) {
    if (datoteke.length === 0) return;
    setRed(datoteke.map((f) => ({ ime: f.name, stanje: "ceka" })));
    const osnova = Math.max(-1, ...slike.map((s) => s.redoslijed)) + 1;
    const azuriraj = (i: number, s: Partial<Slanje>) => setRed((r) => r.map((x, k) => (k === i ? { ...x, ...s } : x)));

    let sljedeca = 0;
    const radnik = async () => {
      while (sljedeca < datoteke.length) {
        const i = sljedeca++;
        azuriraj(i, { stanje: "salje" });
        try {
          const poslano = await posaljiSlikuGalerije(id, datoteke[i]);
          const { data, error } = await sb()
            .from("slike")
            .insert({ galerija_id: id, ...poslano, redoslijed: osnova + i })
            .select()
            .single();
          if (error) throw error;
          setSlike((s) => [...s, data as Slika].sort((a, b) => a.redoslijed - b.redoslijed));
          azuriraj(i, { stanje: "gotovo" });
        } catch (e) {
          azuriraj(i, { stanje: "greska", poruka: e instanceof Error ? e.message : "Greška" });
        }
      }
    };
    await Promise.all([radnik(), radnik(), radnik()]);
    void osvjezi();
  }

  async function pomakni(i: number, smjer: -1 | 1) {
    setSlike(await premjesti("slike", slike, i, smjer));
    void osvjezi();
  }

  async function obrisiSliku(s: Slika) {
    if (!confirm("Obrisati ovu sliku?\n\nMožete je vratiti iz Koša.")) return;
    await sb().from("slike").update({ izbrisano_at: new Date().toISOString() }).eq("id", s.id);
    setSlike((l) => l.filter((x) => x.id !== s.id));
    void osvjezi();
  }

  async function obrisiGaleriju() {
    if (!confirm(`Obrisati cijelu galeriju "${naziv.vrijednost}"?\n\nMožete je vratiti iz Koša.`)) return;
    await sb().from("galerije").update({ izbrisano_at: new Date().toISOString() }).eq("id", id);
    await osvjezi();
    idi("galerije");
  }

  const gotovo = red.filter((s) => s.stanje === "gotovo").length;
  const greske = red.filter((s) => s.stanje === "greska");
  const stanje = [naziv.stanje, opis.stanje].find((s) => s !== "spremljeno") ?? "spremljeno";

  return (
    <>
      <div className="traka-gore">
        <button
          className="gumb-natrag"
          onClick={() => {
            if (salje && !confirm("Slike se još šalju. Ako odete sada, neke se neće spremiti. Svejedno otići?")) return;
            idi("galerije");
          }}
        >
          ← Sve galerije
        </button>
        <Pokazatelj stanje={stanje} />
      </div>

      <label className="polje-naslov">
        Naziv galerije
        <input value={naziv.vrijednost} onChange={naziv.onChange} onFocus={naziv.onFocus} onBlur={naziv.onBlur} />
      </label>
      <label className="polje">
        Kratki opis galerije (nije obavezno)
        <textarea rows={3} value={opis.vrijednost} onChange={opis.onChange} onFocus={opis.onFocus} onBlur={opis.onBlur} />
      </label>

      <div className="dodaj-slike">
        <button className="gumb-veliki zeleni" onClick={() => odabir.current?.click()} disabled={salje}>
          <span>📷</span> Dodaj slike
        </button>
        <p>Možete odabrati više slika odjednom.</p>
        <input
          ref={odabir}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            void dodaj(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
      </div>

      {red.length > 0 && (
        <div className={`napredak ${salje ? "" : "zavrseno"}`}>
          <p>
            {salje ? "Šaljem slike… " : "Gotovo! "}
            Učitano <strong>{gotovo}</strong> od <strong>{red.length}</strong> slika.
          </p>
          <div className="napredak-traka">
            <div style={{ width: `${(100 * (gotovo + greske.length)) / red.length}%` }} />
          </div>
          {salje && <p className="mali">Molim ne zatvarajte ovaj prozor dok slanje ne završi.</p>}
          {greske.length > 0 && (
            <div className="poruka-greska">
              Ove slike nisu poslane:
              <ul>
                {greske.map((g, i) => (
                  <li key={i}>
                    {g.ime}: {g.poruka}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!salje && (
            <button className="gumb" onClick={() => setRed([])}>
              U redu
            </button>
          )}
        </div>
      )}

      <h2>Slike u galeriji ({slike.length})</h2>
      {slike.length === 0 && <p className="velik-tekst">Još nema slika. Kliknite zeleni gumb „Dodaj slike”.</p>}
      <ul className="popis-slika">
        {slike.map((s, i) => (
          <SlikaRedak
            key={s.id}
            slika={s}
            broj={i + 1}
            prva={i === 0}
            zadnja={i === slike.length - 1}
            gore={() => pomakni(i, -1)}
            dolje={() => pomakni(i, 1)}
            obrisi={() => obrisiSliku(s)}
          />
        ))}
      </ul>

      <div className="objava da">
        <a className="gumb" href={`/hr/galerija/${galerija.slug}`} target="_blank">
          Pogledaj galeriju na stranici ↗
        </a>
      </div>
      <div className="opasno">
        <button className="gumb crveni" onClick={obrisiGaleriju}>
          🗑️ Obriši cijelu galeriju
        </button>
      </div>
    </>
  );
}

function SlikaRedak({
  slika,
  broj,
  prva,
  zadnja,
  gore,
  dolje,
  obrisi,
}: {
  slika: Slika;
  broj: number;
  prva: boolean;
  zadnja: boolean;
  gore: () => void;
  dolje: () => void;
  obrisi: () => void;
}) {
  const opis = usePolje(
    slika.opis_hr,
    async (v) => {
      const { error } = await sb().from("slike").update({ opis_hr: v }).eq("id", slika.id);
      if (error) throw error;
    },
    { tablica: "slike", id: slika.id },
  );

  return (
    <li className="slika-redak">
      <a href={urlSlike(slika.putanja)} target="_blank" className="slika-pregled">
        <img src={urlSlike(slika.putanja_mala)} alt="" loading="lazy" />
      </a>
      <div className="slika-opis">
        <label>
          Slika {broj}. Što je na ovoj slici?
          <textarea rows={3} value={opis.vrijednost} onChange={opis.onChange} onFocus={opis.onFocus} onBlur={opis.onBlur} />
        </label>
        <div className="slika-gumbi">
          <button className="gumb" disabled={prva} onClick={gore}>
            ⬆ Gore
          </button>
          <button className="gumb" disabled={zadnja} onClick={dolje}>
            ⬇ Dolje
          </button>
          <button className="gumb crveni" onClick={obrisi}>
            🗑️ Obriši
          </button>
          {opis.stanje !== "spremljeno" && (
            <span className="mali">{opis.stanje === "greska" ? "⚠ Nije spremljeno" : "Spremam…"}</span>
          )}
        </div>
      </div>
    </li>
  );
}
