"use client";

import { sb } from "@/lib/admin";
import { idi } from "./Dijelovi";

export function Pocetna({ email }: { email: string }) {
  return (
    <>
      <h1>Dobar dan!</h1>
      <p className="velik-tekst">Što želite napraviti?</p>
      <div className="veliki-izbor">
        <button className="gumb-veliki zeleni" onClick={() => idi("novi-clanak")}>
          <span>✏️</span> Napiši novi članak
        </button>
        <button className="gumb-veliki" onClick={() => idi("clanci")}>
          <span>📄</span> Moji članci
        </button>
        <button className="gumb-veliki" onClick={() => idi("galerije")}>
          <span>🖼️</span> Galerije slika
        </button>
      </div>
      <div className="podnozje">
        <a href="/hr" target="_blank" className="poveznica">
          Pogledaj stranicu ↗
        </a>
        <button className="poveznica" onClick={() => idi("kos")}>
          🗑️ Koš (obrisano)
        </button>
        <button className="poveznica" onClick={() => sb().auth.signOut()}>
          Odjava ({email})
        </button>
      </div>
    </>
  );
}
