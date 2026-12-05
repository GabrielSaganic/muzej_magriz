"use client";

import { useState } from "react";
import { sb } from "@/lib/admin";

export function Prijava() {
  const [email, setEmail] = useState("");
  const [lozinka, setLozinka] = useState("");
  const [greska, setGreska] = useState("");
  const [radi, setRadi] = useState(false);

  async function prijavi(e: React.FormEvent) {
    e.preventDefault();
    setRadi(true);
    setGreska("");
    const { error } = await sb().auth.signInWithPassword({ email: email.trim(), password: lozinka });
    setRadi(false);
    if (error) setGreska("Email ili lozinka nisu točni. Pokušajte ponovno.");
  }

  return (
    <div className="okvir uski">
      <h1>Muzej Magriž</h1>
      <p className="velik-tekst">Prijavite se za uređivanje stranice.</p>
      <form onSubmit={prijavi} className="obrazac">
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
        </label>
        <label>
          Lozinka
          <input
            type="password"
            value={lozinka}
            onChange={(e) => setLozinka(e.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
        {greska && <p className="poruka-greska">{greska}</p>}
        <button className="gumb glavni" disabled={radi}>
          {radi ? "Prijavljujem…" : "Prijavi se"}
        </button>
      </form>
    </div>
  );
}
