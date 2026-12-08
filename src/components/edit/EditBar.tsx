"use client";

import dynamic from "next/dynamic";
import { useState, type ReactNode } from "react";
import { useEdit } from "./EditContext";

const PageEditor = dynamic(() => import("./PageEditor"), { ssr: false, loading: () => <EditorLoading /> });
const HomeEditor = dynamic(() => import("./HomeEditor"), { ssr: false, loading: () => <EditorLoading /> });
const LoginDialog = dynamic(() => import("./LoginDialog"), { ssr: false });

function EditorLoading() {
  return <p className="edit-loading">Učitavanje…</p>;
}

const SAVE_LABELS = {
  saved: "✓ Sve je spremljeno",
  pending: "Spremam…",
  saving: "Spremam…",
  error: "⚠ Nije spremljeno. Provjerite internet.",
} as const;

/** "Spremi" / "Odjava" bar in the top-right corner while an admin is signed in. */
export function EditBar() {
  const { editing, finishing, justSaved, saveState, save, signOut } = useEdit();
  if (!editing) return null;

  return (
    <div className="edit-bar">
      <span className={`edit-status ${saveState}`}>{SAVE_LABELS[saveState]}</span>
      <button className="edit-btn done" onClick={save} disabled={finishing}>
        {finishing ? "Spremam…" : justSaved ? "✓ Spremljeno" : "💾 Spremi"}
      </button>
      <button className="edit-link" onClick={signOut}>
        Odjava
      </button>
    </div>
  );
}

/** "🔑 Admin" in the corner of the menu: opens the sign-in window over the current page. */
export function LoginButton() {
  const { editing, signedIn } = useEdit();
  const [open, setOpen] = useState(false);
  if (editing) return null;
  return (
    <>
      <button type="button" className="admin-link" onClick={() => setOpen(true)}>
        🔑 Admin
      </button>
      {open && (
        <LoginDialog
          onClose={() => setOpen(false)}
          onSignedIn={() => {
            setOpen(false);
            signedIn();
          }}
        />
      )}
    </>
  );
}

/** Home page: in edit mode the list of pages becomes editable. */
export function EditableHome({ children }: { children: ReactNode }) {
  const { editing } = useEdit();
  return editing ? <HomeEditor /> : children;
}

/** A content page: in edit mode it turns into the editor. */
export function EditablePage({ pageId, children }: { pageId: string; children: ReactNode }) {
  const { editing } = useEdit();
  return editing ? <PageEditor pageId={pageId} /> : children;
}
