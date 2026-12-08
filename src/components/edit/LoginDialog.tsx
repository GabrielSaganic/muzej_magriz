"use client";
// Sign-in window over the current page. Loaded only when someone clicks "🔑 Admin",
// so ordinary visitors never download the login code.

import { useEffect, useState } from "react";
import { isAdmin, supabase } from "@/lib/admin";

export default function LoginDialog({ onSignedIn, onClose }: { onSignedIn: () => void; onClose: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Esc closes the window
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
      if (error) {
        setError(
          error.status === 400
            ? "Email ili lozinka nisu točni. Pokušajte ponovno."
            : "Prijava nije uspjela. Provjerite internet.",
        );
        setBusy(false);
        return;
      }
      if (!(await isAdmin())) {
        await supabase().auth.signOut({ scope: "local" });
        setError("Ovaj račun nema pravo uređivanja.");
        setBusy(false);
        return;
      }
      onSignedIn();
    } catch {
      setError("Prijava nije uspjela. Provjerite internet.");
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <form className="modal login-modal" onSubmit={signIn} role="dialog" aria-modal="true" aria-labelledby="login-title">
        <h2 id="login-title">Prijava za uređivanje</h2>
        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="username"
            autoFocus
            required
          />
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
        {error && <p className="edit-error">{error}</p>}
        <p className="modal-hint">Nakon prijave odmah uređujete ovu stranicu. Kad zatvorite karticu, odjavljeni ste.</p>
        <div className="modal-actions">
          <button type="button" className="edit-secondary" onClick={onClose} disabled={busy}>
            Odustani
          </button>
          <button className="edit-btn" disabled={busy}>
            {busy ? "Prijavljujem…" : "Prijavi se"}
          </button>
        </div>
      </form>
    </div>
  );
}
