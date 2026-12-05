"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { JEZICI, ZASTAVE } from "@/lib/jezici";

export function Izbornik({ naslov, children }: { naslov: string; children: ReactNode }) {
  const [otvoren, setOtvoren] = useState(false);
  const putanja = usePathname();
  // zatvori izbornik na mobitelu nakon klika na poveznicu
  const [prethodna, setPrethodna] = useState(putanja);
  if (prethodna !== putanja) {
    setPrethodna(putanja);
    setOtvoren(false);
  }

  return (
    <>
      <button className="izbornik-gumb" onClick={() => setOtvoren(!otvoren)} aria-expanded={otvoren}>
        ☰ {naslov}
      </button>
      <nav className={`bocna-traka ${otvoren ? "otvorena" : ""}`}>
        <div className="bocna-zaglavlje">
          <h3>{naslov}</h3>
        </div>
        {children}
      </nav>
      {otvoren && <div className="zastor" onClick={() => setOtvoren(false)} />}
    </>
  );
}

export function IzborJezika() {
  const putanja = usePathname() ?? "/hr";
  const ostatak = putanja.split("/").slice(2).join("/");
  const trenutni = putanja.split("/")[1];
  return (
    <div className="izbor-jezika">
      {JEZICI.map((j) => (
        <Link key={j} href={`/${j}${ostatak ? `/${ostatak}` : ""}`} className={j === trenutni ? "aktivan" : ""}>
          {ZASTAVE[j]}
        </Link>
      ))}
    </div>
  );
}
