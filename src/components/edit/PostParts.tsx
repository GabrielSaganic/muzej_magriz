"use client";
// Parts of a post in edit mode: its one main picture and the galleries under it.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { check, insertWithSlug, revalidate, supabase, uploadPageImage } from "@/lib/admin";
import { imageUrl, type Page, type PageImage, type PageSummary } from "@/lib/shared";
import { useEdit } from "./EditContext";

/** The post's main picture: shown on the home page and at the top of the post. */
export function CoverEditor({ pageId, initialImage }: { pageId: string; initialImage: PageImage | null }) {
  const { scheduleRefresh } = useEdit();
  const [image, setImage] = useState(initialImage);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  async function replace(file: File) {
    setBusy(true);
    try {
      const uploaded = await uploadPageImage(pageId, file);
      const row = await check(
        supabase()
          .from("images")
          .insert({ page_id: pageId, ...uploaded, position: (image?.position ?? 1) - 1 })
          .select()
          .single<PageImage>(),
      );
      if (image) await check(supabase().from("images").update({ deleted_at: new Date().toISOString() }).eq("id", image.id));
      setImage(row);
      scheduleRefresh();
    } catch (e) {
      console.error(e);
      alert("Slika se nije poslala. Provjerite internet i pokušajte ponovno.");
    }
    setBusy(false);
  }

  return (
    <section className="cover-editor">
      <h2 className="images-heading">Glavna slika</h2>
      {image ? (
        <div className="cover-current">
          <img src={imageUrl(image.path)} alt="" />
          <button className="edit-secondary" onClick={() => fileInput.current?.click()} disabled={busy}>
            {busy ? "Šaljem…" : "🔄 Zamijeni glavnu sliku"}
          </button>
        </div>
      ) : (
        <button className="add-images cover-add" onClick={() => fileInput.current?.click()} disabled={busy}>
          <span>➕</span>
          {busy ? "Šaljem…" : "Dodaj glavnu sliku"}
        </button>
      )}
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void replace(file);
          e.target.value = "";
        }}
      />
    </section>
  );
}

type Gallery = Pick<PageSummary, "id" | "slug" | "title_hr" | "image_count" | "cover_thumb" | "position">;

/** The galleries under a post: open one, or add a new one with the big plus. */
export function GalleriesEditor({ postId }: { postId: string }) {
  const { markDirty } = useEdit();
  const router = useRouter();
  const [galleries, setGalleries] = useState<Gallery[] | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    check(
      supabase()
        .from("pages_overview")
        .select("id, slug, title_hr, image_count, cover_thumb, position")
        .eq("parent_id", postId)
        .is("deleted_at", null)
        .order("position")
        .order("created_at"),
    )
      .then((rows) => setGalleries((rows ?? []) as Gallery[]))
      .catch((e) => {
        console.error(e);
        setGalleries([]);
      });
  }, [postId]);

  async function create(title: string) {
    const position = Math.max(-1, ...(galleries ?? []).map((g) => g.position)) + 1;
    const gallery = await insertWithSlug<Page>("pages", title, { title_hr: title, parent_id: postId, position });
    markDirty({ table: "pages", id: gallery.id });
    await revalidate();
    router.push(`/hr/${gallery.slug}`);
  }

  return (
    <section className="galleries-editor">
      <h2 className="images-heading">Galerije</h2>
      {galleries === null ? (
        <p className="edit-loading">Učitavanje…</p>
      ) : (
        <div className="card-grid">
          <button className="new-page" onClick={() => setCreating(true)}>
            <span>➕</span>
            Dodaj galeriju
          </button>
          {galleries.map((g) => (
            <Link key={g.id} href={`/hr/${g.slug}`} className="card">
              {g.cover_thumb ? <img src={imageUrl(g.cover_thumb)} alt="" loading="lazy" /> : <div className="card-placeholder">🖼️</div>}
              <div className="card-body">
                <h3>{g.title_hr || "Bez naslova"}</h3>
                <span className="count">
                  {g.image_count} slika · kliknite za dodavanje slika
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
      {creating && <NewGalleryDialog onCreate={create} onClose={() => setCreating(false)} />}
    </section>
  );
}

function NewGalleryDialog({ onCreate, onClose }: { onCreate: (title: string) => Promise<void>; onClose: () => void }) {
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || busy) return;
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
        <h2>Nova galerija</h2>
        <label>
          Kako se zove?
          <input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus placeholder="npr. Obiteljske slike" />
        </label>
        <p className="modal-hint">Nakon toga otvorit će se galerija i u nju dodajete slike.</p>
        {error && <p className="edit-error">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="edit-secondary" onClick={onClose}>
            Odustani
          </button>
          <button className="edit-btn" disabled={busy || !title.trim()}>
            {busy ? "Stvaram…" : "Napravi galeriju →"}
          </button>
        </div>
      </form>
    </div>
  );
}
