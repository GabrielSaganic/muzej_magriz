"use client";
// "🌐 Prijevodi": look at and fix the automatic translations of a post or gallery.
// A row fixed by hand is locked (translation_locked), so DeepL does not overwrite it later.

import { useEffect, useState } from "react";
import { check, revalidate, supabase } from "@/lib/admin";
import { htmlToText, imageUrl, textToHtml, type Page, type PageImage } from "@/lib/shared";
import { TextEditor } from "./TextEditor";

const LANGS = [
  { code: "en", label: "🇬🇧 Engleski" },
  { code: "it", label: "🇮🇹 Talijanski" },
  { code: "de", label: "🇩🇪 Njemački" },
] as const;
type Lang = (typeof LANGS)[number]["code"];

type PageRow = Pick<Page, "id" | "title_hr" | "content_hr"> & Record<string, string | boolean | null>;
type ImageRow = Pick<PageImage, "id" | "thumb_path" | "description_hr"> & Record<string, string | boolean | null>;
/** edits[rowKey][field] = new value, e.g. edits["pages:<id>"]["title_en"] */
type Edits = Record<string, Record<string, string>>;

export function TranslationsButton({ pageId, isGallery }: { pageId: string; isGallery: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="translations-btn" onClick={() => setOpen(true)}>
        🌐 Prijevodi
      </button>
      {open && <TranslationsDialog pageId={pageId} isGallery={isGallery} onClose={() => setOpen(false)} />}
    </>
  );
}

async function fetchTranslations(pageId: string, isGallery: boolean) {
  const [page, images] = await Promise.all([
    check(supabase().from("pages").select("*").eq("id", pageId).single<PageRow>()),
    isGallery
      ? check(supabase().from("images").select("*").eq("page_id", pageId).neq("description_hr", "").order("position"))
      : Promise.resolve([]),
  ]);
  return { page, images: (images ?? []) as ImageRow[] };
}

function TranslationsDialog({ pageId, isGallery, onClose }: { pageId: string; isGallery: boolean; onClose: () => void }) {
  const [lang, setLang] = useState<Lang>("en");
  const [page, setPage] = useState<PageRow | null>(null);
  const [images, setImages] = useState<ImageRow[]>([]);
  const [edits, setEdits] = useState<Edits>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function apply(data: Awaited<ReturnType<typeof fetchTranslations>>) {
    setPage(data.page);
    setImages(data.images);
    setEdits({});
  }

  useEffect(() => {
    fetchTranslations(pageId, isGallery)
      .then(apply)
      .catch((e) => {
        console.error(e);
        setError("Prijevodi se nisu učitali. Provjerite internet.");
      });
  }, [pageId, isGallery]);

  const value = (table: string, row: Record<string, unknown>, field: string) =>
    edits[`${table}:${row.id}`]?.[field] ?? (row[field] as string | null) ?? "";
  const edit = (table: string, id: string, field: string, v: string) =>
    setEdits((e) => ({ ...e, [`${table}:${id}`]: { ...e[`${table}:${id}`], [field]: v } }));

  async function save() {
    setBusy(true);
    setError("");
    try {
      for (const [key, changed] of Object.entries(edits)) {
        const [table, id] = key.split(":");
        // a gallery description is edited as plain text and stored as simple HTML
        const fields = Object.fromEntries(
          Object.entries(changed).map(([f, v]) => [f, isGallery && f.startsWith("content_") ? textToHtml(v) : v]),
        );
        // a translation fixed by hand is locked, so DeepL leaves it alone from now on
        await check(
          supabase()
            .from(table)
            .update({ ...fields, translation_locked: true })
            .eq("id", id),
        );
      }
      await revalidate();
      onClose();
    } catch (e) {
      console.error(e);
      setError("Nije spremljeno. Provjerite internet i pokušajte ponovno.");
      setBusy(false);
    }
  }

  async function unlock(table: "pages" | "images", id: string) {
    setBusy(true);
    setError("");
    try {
      await check(supabase().from(table).update({ translation_locked: false }).eq("id", id));
      await revalidate([{ table, id }]); // translates it again right away
      apply(await fetchTranslations(pageId, isGallery));
    } catch (e) {
      console.error(e);
      setError("Nije uspjelo. Provjerite internet i pokušajte ponovno.");
    }
    setBusy(false);
  }

  const lockBadge = (table: "pages" | "images", row: Record<string, unknown>) =>
    row.translation_locked ? (
      <span className="lock-badge">
        ✋ ručno ispravljeno
        <button type="button" onClick={() => unlock(table, row.id as string)} disabled={busy}>
          Vrati automatski prijevod
        </button>
      </span>
    ) : null;

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="modal translations-modal">
        <h2>🌐 Prijevodi</h2>
        <p className="modal-hint">
          Prijevode radi DeepL sam. Ovdje ispravite ono što je krivo preveo; ispravljeno ostaje kako ste napisali.
        </p>

        <div className="lang-tabs" role="tablist">
          {LANGS.map((l) => (
            <button
              key={l.code}
              role="tab"
              aria-selected={lang === l.code}
              className={lang === l.code ? "on" : ""}
              onClick={() => setLang(l.code)}
            >
              {l.label}
            </button>
          ))}
        </div>

        {!page ? (
          <p className="edit-loading">{error || "Učitavanje…"}</p>
        ) : (
          <>
            <section className="tr-block">
              <div className="tr-head">
                <h3>{isGallery ? "Naziv i opis galerije" : "Naslov i tekst"}</h3>
                {lockBadge("pages", page)}
              </div>
              <p className="tr-original">
                <span>Hrvatski:</span> {page.title_hr}
              </p>
              <input
                value={value("pages", page, `title_${lang}`)}
                onChange={(e) => edit("pages", page.id, `title_${lang}`, e.target.value)}
                aria-label="Naslov u prijevodu"
              />

              {isGallery ? (
                <>
                  {page.content_hr && (
                    <p className="tr-original">
                      <span>Hrvatski:</span> {htmlToText(page.content_hr)}
                    </p>
                  )}
                  <textarea
                    rows={4}
                    value={
                      edits[`pages:${page.id}`]?.[`content_${lang}`] ?? htmlToText((page[`content_${lang}`] as string) ?? "")
                    }
                    onChange={(e) => edit("pages", page.id, `content_${lang}`, e.target.value)}
                    placeholder="Opis galerije u prijevodu"
                    aria-label="Opis galerije u prijevodu"
                  />
                </>
              ) : (
                <TextEditor
                  key={lang}
                  initialHtml={value("pages", page, `content_${lang}`)}
                  onChange={(html) => edit("pages", page.id, `content_${lang}`, html)}
                />
              )}
            </section>

            {images.length > 0 && (
              <section className="tr-block">
                <h3>Opisi slika</h3>
                {images.map((img) => (
                  <div key={img.id} className="tr-image">
                    <img src={imageUrl(img.thumb_path)} alt="" />
                    <div>
                      <p className="tr-original">
                        <span>Hrvatski:</span> {img.description_hr}
                      </p>
                      <input
                        value={value("images", img, `description_${lang}`)}
                        onChange={(e) => edit("images", img.id, `description_${lang}`, e.target.value)}
                        aria-label="Opis slike u prijevodu"
                      />
                      {lockBadge("images", img)}
                    </div>
                  </div>
                ))}
              </section>
            )}
          </>
        )}

        {error && page && <p className="edit-error">{error}</p>}
        <div className="modal-actions">
          <button className="edit-secondary" onClick={onClose} disabled={busy}>
            Odustani
          </button>
          <button className="edit-btn" onClick={save} disabled={busy || Object.keys(edits).length === 0}>
            {busy ? "Spremam…" : "Spremi prijevode"}
          </button>
        </div>
      </div>
    </div>
  );
}
