"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type S = { mala: string; velika: string; sirina: number | null; visina: number | null; opis: string };

/** Mreža slika + prikaz preko cijelog ekrana (strelice, tipkovnica, povlačenje prstom). */
export function Pregled({ slike }: { slike: S[] }) {
  const [otvorena, setOtvorena] = useState<number | null>(null);
  const dodir = useRef<number | null>(null);

  const pomakni = useCallback(
    (smjer: number) => setOtvorena((i) => (i === null ? null : (i + smjer + slike.length) % slike.length)),
    [slike.length],
  );

  useEffect(() => {
    if (otvorena === null) return;
    const tipka = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOtvorena(null);
      if (e.key === "ArrowRight") pomakni(1);
      if (e.key === "ArrowLeft") pomakni(-1);
    };
    document.addEventListener("keydown", tipka);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", tipka);
      document.body.style.overflow = "";
    };
  }, [otvorena, pomakni]);

  const s = otvorena !== null ? slike[otvorena] : null;

  return (
    <>
      <div className="mreza-slika">
        {slike.map((sl, i) => (
          <button key={sl.velika} className="slicica" onClick={() => setOtvorena(i)}>
            <img src={sl.mala} alt={sl.opis} loading="lazy" width={sl.sirina ?? undefined} height={sl.visina ?? undefined} />
          </button>
        ))}
      </div>

      {s && (
        <div
          className="lightbox"
          onClick={(e) => e.target === e.currentTarget && setOtvorena(null)}
          onTouchStart={(e) => (dodir.current = e.touches[0].clientX)}
          onTouchEnd={(e) => {
            if (dodir.current === null) return;
            const dx = e.changedTouches[0].clientX - dodir.current;
            if (Math.abs(dx) > 50) pomakni(dx < 0 ? 1 : -1);
            dodir.current = null;
          }}
        >
          <button className="lb-zatvori" onClick={() => setOtvorena(null)} aria-label="Zatvori">
            ✕
          </button>
          {slike.length > 1 && (
            <button className="lb-strelica lijevo" onClick={() => pomakni(-1)} aria-label="Prethodna">
              ‹
            </button>
          )}
          <figure>
            <img src={s.velika} alt={s.opis} />
            {s.opis && <figcaption>{s.opis}</figcaption>}
            <div className="lb-brojac">
              {otvorena! + 1} / {slike.length}
            </div>
          </figure>
          {slike.length > 1 && (
            <button className="lb-strelica desno" onClick={() => pomakni(1)} aria-label="Sljedeća">
              ›
            </button>
          )}
        </div>
      )}
    </>
  );
}
