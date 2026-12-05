"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { osvjezi, sb, umetniSaSlugom, useAutoSpremanje } from "@/lib/admin";
import type { Clanak } from "@/lib/zajednicko";
import { Natrag, Pokazatelj, idi } from "./Dijelovi";
import { Uredivac } from "./Uredivac";
import { premjesti } from "./redoslijed";

// ─── Popis ──────────────────────────────────────────────────────────────────
export function ClanciPopis() {
  const [clanci, setClanci] = useState<Clanak[] | null>(null);

  useEffect(() => {
    sb()
      .from("clanci")
      .select("*")
      .is("izbrisano_at", null)
      .order("redoslijed")
      .order("created_at", { ascending: false })
      .then(({ data }) => setClanci(data ?? []));
  }, []);

  async function pomakni(i: number, smjer: -1 | 1) {
    if (!clanci) return;
    const novi = await premjesti("clanci", clanci, i, smjer);
    setClanci(novi);
    void osvjezi();
  }

  return (
    <>
      <Natrag na="" tekst="Početni ekran" />
      <h1>Moji članci</h1>
      <button className="gumb-veliki zeleni" onClick={() => idi("novi-clanak")}>
        <span>✏️</span> Napiši novi članak
      </button>
      {clanci === null && <p className="velik-tekst">Učitavanje…</p>}
      {clanci?.length === 0 && <p className="velik-tekst">Još nema članaka.</p>}
      <ul className="popis">
        {clanci?.map((c, i) => (
          <li key={c.id} className="redak">
            <div className="redak-strelice">
              <button disabled={i === 0} onClick={() => pomakni(i, -1)} aria-label="Pomakni gore">
                ⬆
              </button>
              <button disabled={i === clanci.length - 1} onClick={() => pomakni(i, 1)} aria-label="Pomakni dolje">
                ⬇
              </button>
            </div>
            <div className="redak-tekst">
              <strong>{c.naslov_hr || "(bez naslova)"}</strong>
              <span className={`oznaka ${c.objavljeno ? "objavljeno" : "skica"}`}>
                {c.objavljeno ? "Na stranici" : "Nije još na stranici"}
              </span>
            </div>
            <button className="gumb" onClick={() => idi(`clanak/${c.id}`)}>
              ✏️ Uredi
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

// ─── Novi članak: prvo samo naslov ───────────────────────────────────────────
export function NoviClanak() {
  const [naslov, setNaslov] = useState("");
  const [radi, setRadi] = useState(false);
  const [greska, setGreska] = useState("");

  async function napravi(e: React.FormEvent) {
    e.preventDefault();
    if (!naslov.trim()) return;
    setRadi(true);
    try {
      const { data: prvi } = await sb().from("clanci").select("redoslijed").order("redoslijed").limit(1);
      const c = await umetniSaSlugom<Clanak>("clanci", naslov, {
        naslov_hr: naslov.trim(),
        redoslijed: (prvi?.[0]?.redoslijed ?? 0) - 1, // novi članak ide na vrh
      });
      idi(`clanak/${c.id}`);
    } catch {
      setGreska("Nešto nije u redu. Provjerite internet i pokušajte ponovno.");
      setRadi(false);
    }
  }

  return (
    <>
      <Natrag na="" tekst="Početni ekran" />
      <h1>Novi članak</h1>
      <form onSubmit={napravi} className="obrazac">
        <label>
          Kako se zove članak?
          <input
            value={naslov}
            onChange={(e) => setNaslov(e.target.value)}
            autoFocus
            placeholder="npr. Stari mlin u Martinšćici"
          />
        </label>
        {greska && <p className="poruka-greska">{greska}</p>}
        <button className="gumb glavni" disabled={radi || !naslov.trim()}>
          Dalje →
        </button>
      </form>
    </>
  );
}

// ─── Uređivanje ─────────────────────────────────────────────────────────────
export function ClanakUredi({ id }: { id: string }) {
  const [clanak, setClanak] = useState<Clanak | null | undefined>(undefined);

  useEffect(() => {
    sb()
      .from("clanci")
      .select("*")
      .eq("id", id)
      .maybeSingle()
      .then(({ data }) => setClanak(data));
  }, [id]);

  if (clanak === undefined) return <p className="velik-tekst">Učitavanje…</p>;
  if (clanak === null)
    return (
      <>
        <Natrag na="clanci" />
        <p className="velik-tekst">Članak nije pronađen.</p>
      </>
    );
  return <UrediObrazac pocetni={clanak} />;
}

function UrediObrazac({ pocetni }: { pocetni: Clanak }) {
  const [naslov, setNaslov] = useState(pocetni.naslov_hr);
  const [html, setHtml] = useState(pocetni.sadrzaj_hr);
  const [objavljeno, setObjavljeno] = useState(pocetni.objavljeno);
  const trebaPrijevod = useRef(false);
  const id = pocetni.id;

  const vrijednost = useMemo(() => ({ naslov, html }), [naslov, html]);
  const stanje = useAutoSpremanje(vrijednost, async (v) => {
    const { error } = await sb().from("clanci").update({ naslov_hr: v.naslov, sadrzaj_hr: v.html }).eq("id", id);
    if (error) throw error;
    trebaPrijevod.current = true;
    if (objavljeno) void osvjezi();
  });

  // Prevedi 30 s nakon zadnjeg spremanja te prilikom izlaska s ekrana.
  useEffect(() => {
    if (stanje !== "spremljeno" || !trebaPrijevod.current) return;
    const t = setTimeout(() => {
      trebaPrijevod.current = false;
      void osvjezi({ tablica: "clanci", id });
    }, 30000);
    return () => clearTimeout(t);
  }, [stanje, id]);
  useEffect(
    () => () => {
      if (trebaPrijevod.current) void osvjezi({ tablica: "clanci", id });
    },
    [id],
  );

  async function postaviObjavu(da: boolean) {
    const { error } = await sb().from("clanci").update({ objavljeno: da }).eq("id", id);
    if (error) return alert("Nije uspjelo. Provjerite internet i pokušajte ponovno.");
    setObjavljeno(da);
    trebaPrijevod.current = false;
    await osvjezi({ tablica: "clanci", id });
  }

  async function obrisi() {
    if (!confirm(`Obrisati članak "${naslov}"?\n\nMožete ga vratiti iz Koša.`)) return;
    await sb().from("clanci").update({ izbrisano_at: new Date().toISOString() }).eq("id", id);
    await osvjezi();
    idi("clanci");
  }

  return (
    <>
      <div className="traka-gore">
        <Natrag na="clanci" tekst="Svi članci" />
        <Pokazatelj stanje={stanje} />
      </div>

      <label className="polje-naslov">
        Naslov
        <input value={naslov} onChange={(e) => setNaslov(e.target.value)} />
      </label>

      <Uredivac clanakId={id} pocetno={pocetni.sadrzaj_hr} promjena={setHtml} />

      <div className={`objava ${objavljeno ? "da" : "ne"}`}>
        {objavljeno ? (
          <>
            <p>✅ Ovaj članak je na stranici i svi ga mogu vidjeti.</p>
            <div className="gumbi">
              <a className="gumb" href={`/hr/clanak/${pocetni.slug}`} target="_blank">
                Pogledaj na stranici ↗
              </a>
              <button className="gumb" onClick={() => postaviObjavu(false)}>
                Makni sa stranice
              </button>
            </div>
          </>
        ) : (
          <>
            <p>Ovaj članak još NIJE na stranici. Kad ste gotovi, kliknite zeleni gumb.</p>
            <button className="gumb glavni" onClick={() => postaviObjavu(true)}>
              ✅ Objavi na stranici
            </button>
          </>
        )}
      </div>

      <div className="opasno">
        <button className="gumb crveni" onClick={obrisi}>
          🗑️ Obriši članak
        </button>
      </div>
    </>
  );
}
