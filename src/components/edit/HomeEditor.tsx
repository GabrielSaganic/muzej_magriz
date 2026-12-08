"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { check, deletePage, insertWithSlug, moveItem, revalidate, supabase } from "@/lib/admin";
import { imageUrl, type Page, type PageSummary } from "@/lib/shared";
import { useEdit } from "./EditContext";

type Row = Pick<
  PageSummary,
  "id" | "slug" | "title_hr" | "parent_id" | "position" | "image_count" | "cover_thumb" | "cover_large"
>;
const COLUMNS = "id, slug, title_hr, parent_id, position, image_count, cover_thumb, cover_large";

async function fetchPages(): Promise<Row[]> {
  const rows = await check(
    supabase()
      .from("pages_overview")
      .select(COLUMNS)
      .is("parent_id", null) // galleries are edited inside their post
      .order("position")
      .order("created_at"),
  );
  return (rows ?? []) as Row[];
}

/** Home page in edit mode: all posts, add, reorder, delete. */
export default function HomeEditor() {
  const { scheduleRefresh, markDirty } = useEdit();
  const router = useRouter();
  const [pages, setPages] = useState<Row[] | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    fetchPages()
      .then(setPages)
      .catch((e) => {
        console.error(e);
        setPages([]);
      });
  }, []);

  async function move(index: number, direction: -1 | 1) {
    if (!pages) return;
    try {
      setPages(await moveItem("pages", pages, index, direction));
      scheduleRefresh();
    } catch (e) {
      console.error(e);
      alert("Nije uspjelo. Provjerite internet i pokušajte ponovno.");
    }
  }

  async function remove(page: Row) {
    if (!confirm(`Obrisati stranicu „${page.title_hr || "bez naslova"}”?\n\nOvo se ne može poništiti.`)) return;
    try {
      await deletePage(page.id);
      setPages(await fetchPages());
      scheduleRefresh();
    } catch (e) {
      console.error(e);
      alert("Nije uspjelo. Provjerite internet i pokušajte ponovno.");
    }
  }

  async function create(title: string) {
    const first = pages?.[0]?.position ?? 0;
    const page = await insertWithSlug<Page>("pages", title, { title_hr: title, position: first - 1 }); // new pages go first
    markDirty({ table: "pages", id: page.id });
    await revalidate();
    router.push(`/hr/${page.slug}`);
  }

  return (
    <main id="main" className="main home-editing">
      <p className="edit-hint feed-hint">
        Kliknite objavu da je otvorite i uredite. Gumbima „Gore” i „Dolje” mijenjate redoslijed.
      </p>

      {pages === null ? (
        <p className="edit-loading">Učitavanje…</p>
      ) : (
        <div className="feed">
          <button className="new-page" onClick={() => setCreating(true)}>
            <span>➕</span>
            Nova objava
          </button>
          {pages.map((p, i) => (
            <article key={p.id} className="feed-post edit-post">
              <Link href={`/hr/${p.slug}`} className="edit-post-open">
                {p.cover_large ? (
                  <img src={imageUrl(p.cover_large)} alt="" loading="lazy" />
                ) : (
                  <div className="card-placeholder">📄</div>
                )}
                <div className="feed-body">
                  <h2>{p.title_hr || "Bez naslova"}</h2>
                  <span className="count">kliknite za uređivanje</span>
                </div>
              </Link>
              <div className="edit-card-actions">
                <button onClick={() => move(i, -1)} disabled={i === 0}>
                  ▲ Gore
                </button>
                <button onClick={() => move(i, 1)} disabled={i === pages.length - 1}>
                  ▼ Dolje
                </button>
                <button className="delete" onClick={() => remove(p)}>
                  🗑️ Obriši
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {creating && <NewPageDialog onCreate={create} onClose={() => setCreating(false)} />}
    </main>
  );
}

function NewPageDialog({ onCreate, onClose }: { onCreate: (title: string) => Promise<void>; onClose: () => void }) {
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    setError("");
    try {
      await onCreate(title.trim());
    } catch (err) {
      console.error(err);
      setError("Nešto nije u redu. Provjerite internet i pokušajte ponovno.");
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal" onSubmit={submit}>
        <h2>Nova objava</h2>
        <label>
          Kako se zove?
          <input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus placeholder="npr. Stari mlin u Martinšćici" />
        </label>
        {error && <p className="edit-error">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="edit-secondary" onClick={onClose}>
            Odustani
          </button>
          <button className="edit-btn" disabled={busy || !title.trim()}>
            {busy ? "Stvaram…" : "Napravi objavu →"}
          </button>
        </div>
      </form>
    </div>
  );
}
