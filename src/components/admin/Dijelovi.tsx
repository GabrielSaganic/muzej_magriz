"use client";

export function idi(put: string) {
  window.location.hash = put ? `/${put}` : "";
}

export function Natrag({ na, tekst = "Natrag" }: { na: string; tekst?: string }) {
  return (
    <button className="gumb-natrag" onClick={() => idi(na)}>
      ← {tekst}
    </button>
  );
}

export function Pokazatelj({ stanje }: { stanje: "spremljeno" | "ceka" | "sprema" | "greska" }) {
  const tekst = {
    spremljeno: "✓ Sve je spremljeno",
    ceka: "Pišete…",
    sprema: "Spremam…",
    greska: "⚠ Nije spremljeno — provjerite internet",
  }[stanje];
  return <div className={`pokazatelj ${stanje}`}>{tekst}</div>;
}
