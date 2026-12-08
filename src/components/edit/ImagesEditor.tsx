"use client";

import { useEffect, useRef, useState } from "react";
import { check, deleteImageFiles, deleteImageRow, moveItem, supabase, uploadPageImage } from "@/lib/admin";
import { imageUrl, type PageImage } from "@/lib/shared";
import { useAutosave, useEdit } from "./EditContext";

const UPLOAD_CONCURRENCY = 3;
const UNDO_SECONDS = 10;

type Upload = { total: number; done: number; failed: { name: string; message: string }[] };

/** A gallery's pictures: a big "add" button, then the pictures to describe, reorder or delete. */
export function ImagesEditor({
  pageId,
  initialImages,
  heading = "Slike",
}: {
  pageId: string;
  initialImages: PageImage[];
  heading?: string;
}) {
  const { scheduleRefresh } = useEdit();
  const [images, setImages] = useState(initialImages);
  const [upload, setUpload] = useState<Upload | null>(null);
  const [deleted, setDeleted] = useState<PageImage | null>(null);
  // The row of a deleted picture is gone at once; its files are kept until "Vrati" can no longer be clicked.
  const awaitingPurge = useRef<PageImage | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const uploading = upload !== null && upload.done + upload.failed.length < upload.total;

  useEffect(() => {
    if (!uploading) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [uploading]);

  function purgeFiles() {
    const image = awaitingPurge.current;
    awaitingPurge.current = null;
    if (image) void deleteImageFiles([image]);
  }

  // the "image deleted / undo" message disappears after a while; then the files go too
  useEffect(() => {
    if (!deleted) return;
    const t = setTimeout(() => {
      purgeFiles();
      setDeleted(null);
    }, UNDO_SECONDS * 1000);
    return () => clearTimeout(t);
  }, [deleted]);

  // leaving the page: "Vrati" is no longer possible
  useEffect(() => purgeFiles, []);

  async function addImages(files: File[]) {
    files = files.filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name));
    if (files.length === 0 || uploading) return;
    setUpload({ total: files.length, done: 0, failed: [] });
    const basePosition = Math.max(-1, ...images.map((img) => img.position)) + 1;

    let next = 0;
    const worker = async () => {
      while (next < files.length) {
        const i = next++;
        try {
          const uploaded = await uploadPageImage(pageId, files[i]);
          const row: PageImage = await check(
            supabase()
              .from("images")
              .insert({ page_id: pageId, ...uploaded, position: basePosition + i })
              .select()
              .single<PageImage>(),
          ).then((r) => r!);
          setImages((list) => [...list, row].sort((a, b) => a.position - b.position));
          setUpload((u) => u && { ...u, done: u.done + 1 });
        } catch (e) {
          const message = e instanceof Error ? e.message : "greška";
          setUpload((u) => u && { ...u, failed: [...u.failed, { name: files[i].name, message }] });
        }
      }
    };
    await Promise.all(Array.from({ length: UPLOAD_CONCURRENCY }, worker));
    scheduleRefresh();
  }

  async function move(index: number, direction: -1 | 1) {
    try {
      setImages(await moveItem("images", images, index, direction));
      scheduleRefresh();
    } catch (e) {
      console.error(e);
      alert("Nije uspjelo. Provjerite internet i pokušajte ponovno.");
    }
  }

  async function remove(image: PageImage) {
    purgeFiles(); // only the last deleted picture can be brought back
    try {
      await deleteImageRow(image.id);
      awaitingPurge.current = image;
      setImages((list) => list.filter((x) => x.id !== image.id));
      setDeleted(image);
      scheduleRefresh();
    } catch (e) {
      console.error(e);
      alert("Nije uspjelo. Provjerite internet i pokušajte ponovno.");
    }
  }

  async function undoRemove() {
    if (!deleted) return;
    const image = deleted;
    setDeleted(null);
    if (awaitingPurge.current?.id !== image.id) return; // its files are already gone
    awaitingPurge.current = null;
    try {
      await check(supabase().from("images").insert(image)); // the same row again, with its description and place
      setImages((list) => [...list, image].sort((a, b) => a.position - b.position));
      scheduleRefresh();
    } catch (e) {
      console.error(e);
      // show "Vrati" again so it can be retried
      awaitingPurge.current = image;
      setDeleted(image);
      alert("Nije uspjelo. Provjerite internet i pokušajte ponovno.");
    }
  }

  return (
    <section
      className={`images-editor ${dragOver ? "drag-over" : ""}`}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setDragOver(false)}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        setDragOver(false);
        void addImages(Array.from(e.dataTransfer.files));
      }}
    >
      <h2 className="images-heading">
        {heading} ({images.length})
      </h2>

      {upload && (
        <div className={`upload-progress ${uploading ? "" : "finished"}`}>
          <p>
            {uploading ? "Šaljem slike… " : "Gotovo! "}
            Poslano <strong>{upload.done}</strong> od <strong>{upload.total}</strong>.
            {uploading && " Molim ne zatvarajte prozor."}
          </p>
          <div className="progress-bar">
            <div style={{ width: `${(100 * (upload.done + upload.failed.length)) / upload.total}%` }} />
          </div>
          {upload.failed.length > 0 && (
            <ul className="upload-errors">
              {upload.failed.map((f, i) => (
                <li key={i}>
                  ⚠ {f.name}: {f.message}
                </li>
              ))}
            </ul>
          )}
          {!uploading && (
            <button className="edit-secondary" onClick={() => setUpload(null)}>
              U redu
            </button>
          )}
        </div>
      )}

      <div className="edit-image-grid">
        <button className="add-images" onClick={() => fileInput.current?.click()} disabled={uploading}>
          <span>➕</span>
          Dodaj slike
          <small>kliknite ovdje i odaberite slike (može više odjednom)</small>
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            void addImages(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
        {images.map((img, i) => (
          <ImageCard
            key={img.id}
            image={img}
            isFirst={i === 0}
            isLast={i === images.length - 1}
            onMove={(dir) => move(i, dir)}
            onRemove={() => remove(img)}
          />
        ))}
      </div>

      {deleted && (
        <div className="undo-toast" role="status">
          Slika je obrisana.
          <button onClick={undoRemove}>↩ Vrati</button>
        </div>
      )}
    </section>
  );
}

function ImageCard({
  image,
  isFirst,
  isLast,
  onMove,
  onRemove,
}: {
  image: PageImage;
  isFirst: boolean;
  isLast: boolean;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
}) {
  const { markDirty } = useEdit();
  const [description, setDescription] = useState(image.description_hr);
  useAutosave(description, async (v) => {
    await check(supabase().from("images").update({ description_hr: v.trim() }).eq("id", image.id));
    markDirty({ table: "images", id: image.id });
  });

  return (
    <figure className="edit-image">
      <a href={imageUrl(image.path)} target="_blank" rel="noreferrer" title="Otvori veliku sliku">
        <img src={imageUrl(image.thumb_path)} alt="" loading="lazy" />
      </a>
      <textarea
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="Dodaj opis…"
        rows={2}
        aria-label="Opis slike"
      />
      <div className="edit-image-actions">
        <button onClick={() => onMove(-1)} disabled={isFirst} aria-label="Pomakni lijevo" title="Pomakni lijevo">
          ◀
        </button>
        <button onClick={() => onMove(1)} disabled={isLast} aria-label="Pomakni desno" title="Pomakni desno">
          ▶
        </button>
        <button className="delete" onClick={onRemove}>
          🗑️ Obriši
        </button>
      </div>
    </figure>
  );
}
