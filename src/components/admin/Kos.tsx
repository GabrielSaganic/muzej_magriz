"use client";

import { useEffect, useState } from "react";
import { osvjezi, sb } from "@/lib/admin";
import { urlSlike } from "@/lib/zajednicko";
import { Natrag } from "./Dijelovi";

type Stavka = {
  tablica: "clanci" | "galerije" | "slike";
  id: string;
  naziv: string;
  vrsta: string;
  slika?: string;
  kada: string;
};

export function Kos() {
  const [stavke, setStavke] = useState<Stavka[] | null>(null);

  useEffect(() => {
    void (async () => {
      const [c, g, s] = await Promise.all([
        sb().from("clanci").select("id, naslov_hr, izbrisano_at").not("izbrisano_at", "is", null),
        sb().from("galerije").select("id, naziv_hr, izbrisano_at").not("izbrisano_at", "is", null),
        sb()
          .from("slike")
          .select("id, opis_hr, putanja_mala, izbrisano_at, galerije(naziv_hr)")
          .not("izbrisano_at", "is", null)
          .limit(500),
      ]);
      const sve: Stavka[] = [
        ...(c.data ?? []).map((x) => ({
          tablica: "clanci" as const,
          id: x.id,
          naziv: x.naslov_hr,
          vrsta: "Članak",
          kada: x.izbrisano_at,
        })),
        ...(g.data ?? []).map((x) => ({
          tablica: "galerije" as const,
          id: x.id,
          naziv: x.naziv_hr,
          vrsta: "Galerija",
          kada: x.izbrisano_at,
        })),
        ...(s.data ?? []).map((x) => ({
          tablica: "slike" as const,
          id: x.id,
          naziv: x.opis_hr || "Slika bez opisa",
          vrsta: `Slika iz galerije „${(x.galerije as unknown as { naziv_hr: string } | null)?.naziv_hr ?? "?"}”`,
          slika: x.putanja_mala,
          kada: x.izbrisano_at,
        })),
      ];
      sve.sort((a, b) => b.kada.localeCompare(a.kada));
      setStavke(sve);
    })();
  }, []);

  async function vrati(s: Stavka) {
    await sb().from(s.tablica).update({ izbrisano_at: null }).eq("id", s.id);
    setStavke((l) => l?.filter((x) => x.id !== s.id) ?? null);
    void osvjezi();
  }

  return (
    <>
      <Natrag na="" tekst="Početni ekran" />
      <h1>🗑️ Koš</h1>
      <p className="velik-tekst">Ovdje je sve što ste obrisali. Ako ste nešto obrisali greškom, kliknite „Vrati”.</p>
      {stavke === null && <p className="velik-tekst">Učitavanje…</p>}
      {stavke?.length === 0 && <p className="velik-tekst">Koš je prazan.</p>}
      <ul className="popis">
        {stavke?.map((s) => (
          <li key={s.id} className="redak">
            {s.slika && <img className="redak-slika" src={urlSlike(s.slika)} alt="" />}
            <div className="redak-tekst">
              <strong>{s.naziv}</strong>
              <span>
                {s.vrsta} · obrisano {new Date(s.kada).toLocaleDateString("hr-HR")}
              </span>
            </div>
            <button className="gumb glavni" onClick={() => vrati(s)}>
              ↩ Vrati
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
