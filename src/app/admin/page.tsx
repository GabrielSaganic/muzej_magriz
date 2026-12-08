"use client";

import { useEffect, useState } from "react";
import { isAdmin, supabase } from "@/lib/admin";
import { EDITING_STORAGE_KEY } from "@/lib/shared";

/** Open the site in edit mode. */
function openEditor() {
  sessionStorage.setItem(EDITING_STORAGE_KEY, "1");
  window.location.replace("/hr");
}

/** Sign-in page. After signing in, editing happens directly on the public site. */
export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // already signed in as admin: go straight to the site
  useEffect(() => {
    isAdmin().then((ok) => ok && openEditor());
  }, []);

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setBusy(false);
      setError("Email ili lozinka nisu točni. Pokušajte ponovno.");
      return;
    }
    if (!(await isAdmin())) {
      await supabase().auth.signOut();
      setBusy(false);
      setError("Ovaj račun nema pravo uređivanja.");
      return;
    }
    openEditor();
  }

  return (
    <main className="login">
      <h1>Muzej Magriž</h1>
      <p>Prijavite se za uređivanje stranice.</p>
      <form onSubmit={signIn}>
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
        </label>
        <label>
          Lozinka
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button disabled={busy}>{busy ? "Prijavljujem…" : "Prijavi se"}</button>
      </form>
      <p className="hint">Nakon prijave otvorit će se stranica muzeja i odmah je možete uređivati.</p>
    </main>
  );
}
