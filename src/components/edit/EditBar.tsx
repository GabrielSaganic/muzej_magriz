"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import { useEdit } from "./EditContext";

const PageEditor = dynamic(() => import("./PageEditor"), { ssr: false, loading: () => <EditorLoading /> });
const HomeEditor = dynamic(() => import("./HomeEditor"), { ssr: false, loading: () => <EditorLoading /> });

function EditorLoading() {
  return <p className="edit-loading">Učitavanje…</p>;
}

const SAVE_LABELS = {
  saved: "✓ Sve je spremljeno",
  pending: "Spremam…",
  saving: "Spremam…",
  error: "⚠ Nije spremljeno. Provjerite internet.",
} as const;

/** "Uredi" / "Gotovo" button in the top-right corner; only admins see it. */
export function EditBar() {
  const { isAdmin, editing, finishing, justSaved, saveState, startEditing, save, signOut } = useEdit();
  if (!isAdmin) return null;

  if (!editing) {
    return (
      <div className="edit-bar">
        <button className="edit-btn" onClick={startEditing}>
          ✏️ Uredi
        </button>
        <button className="edit-link" onClick={signOut}>
          Odjava
        </button>
      </div>
    );
  }

  return (
    <div className="edit-bar editing">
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
