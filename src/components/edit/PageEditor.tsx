"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { check, revalidate, supabase } from "@/lib/admin";
import { htmlToText, textToHtml, type Page, type PageImage } from "@/lib/shared";
import { useAutosave, useEdit } from "./EditContext";
import { ImagesEditor } from "./ImagesEditor";
import { CoverEditor, GalleriesEditor } from "./PostParts";
import { TextEditor } from "./TextEditor";
import { TranslationsButton } from "./TranslationsDialog";

const PAGE_SIZE = 1000; // Supabase returns at most 1000 rows per request

async function loadPage(by: { pageId?: string; slug?: string }) {
  const query = supabase().from("pages").select("*").is("deleted_at", null);
  const page = await check(
    (by.pageId ? query.eq("id", by.pageId) : query.eq("slug", by.slug ?? "")).maybeSingle<Page>(),
  );
  if (!page) return null;
  const images: PageImage[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const data = await check(
      supabase()
        .from("images")
        .select("*")
        .eq("page_id", page.id)
        .is("deleted_at", null)
        .order("position")
        .order("created_at")
        .range(from, from + PAGE_SIZE - 1),
    );
    const rows = (data ?? []) as PageImage[];
    images.push(...rows);
    if (rows.length < PAGE_SIZE) break;
  }
  return { page, images };
}

export default function PageEditor({ pageId, slug }: { pageId?: string; slug?: string }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof loadPage>> | undefined>(undefined);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    loadPage({ pageId, slug })
      .then(setData)
      .catch((e) => {
        console.error(e);
        setFailed(true);
      });
  }, [pageId, slug]);

  if (failed) return <p className="edit-loading">Stranica se nije učitala. Provjerite internet i osvježite stranicu.</p>;
  if (data === undefined) return <p className="edit-loading">Učitavanje…</p>;
  if (data === null)
    return (
      <div className="page">
        <h1>Ova stranica ne postoji</h1>
        <Link href="/hr" className="back-link">
          ← Početna
        </Link>
      </div>
    );
  if (data.page.parent_id) return <GalleryForm key={data.page.id} page={data.page} images={data.images} />;
  return <PageForm key={data.page.id} page={data.page} images={data.images} />;
}

function PageForm({ page, images }: { page: Page; images: PageImage[] }) {
  const { markDirty } = useEdit();
  const router = useRouter();
  const id = page.id;

  const [title, setTitle] = useState(page.title_hr);
  useAutosave(title, async (v) => {
    await check(supabase().from("pages").update({ title_hr: v.trim() }).eq("id", id));
    markDirty({ table: "pages", id });
  });

  const [content, setContent] = useState(page.content_hr);
  useAutosave(
    content,
    async (v) => {
      await check(supabase().from("pages").update({ content_hr: v }).eq("id", id));
      markDirty({ table: "pages", id });
    },
    1500,
  );

  async function removePage() {
    if (!confirm(`Obrisati stranicu „${title || "bez naslova"}”?\n\nMožete je vratiti s početne stranice (dolje, „Obrisane stranice”).`))
      return;
    try {
      await check(supabase().from("pages").update({ deleted_at: new Date().toISOString() }).eq("id", id));
      await revalidate();
      router.push("/hr");
    } catch (e) {
      console.error(e);
      alert("Nije uspjelo. Provjerite internet i pokušajte ponovno.");
    }
  }

  return (
    <article className="page page-editing">
      <div className="editor-top">
        <Link href="/hr" className="back-link">
          ← Početna
        </Link>
        <TranslationsButton pageId={id} isGallery={false} />
      </div>

      <input
        className="edit-title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Naslov objave"
        aria-label="Naslov objave"
      />

      <CoverEditor pageId={id} initialImage={images[0] ?? null} />

      <h2 className="images-heading">Tekst</h2>
      <TextEditor initialHtml={page.content_hr} onChange={setContent} />

      <GalleriesEditor postId={id} />

      <div className="danger-zone">
        <button className="edit-danger" onClick={removePage}>
          🗑️ Obriši ovu objavu
        </button>
      </div>
    </article>
  );
}

/** A gallery: its name and its pictures, nothing else. */
function GalleryForm({ page, images }: { page: Page; images: PageImage[] }) {
  const { markDirty } = useEdit();
  const router = useRouter();
  const id = page.id;
  const [parent, setParent] = useState<Pick<Page, "slug" | "title_hr"> | null>(null);

  useEffect(() => {
    check(supabase().from("pages").select("slug, title_hr").eq("id", page.parent_id!).maybeSingle<Pick<Page, "slug" | "title_hr">>())
      .then(setParent)
      .catch(console.error);
  }, [page.parent_id]);
  const backHref = parent ? `/hr/${parent.slug}` : "/hr";

  const [title, setTitle] = useState(page.title_hr);
  useAutosave(title, async (v) => {
    await check(supabase().from("pages").update({ title_hr: v.trim() }).eq("id", id));
    markDirty({ table: "pages", id });
  });

  const [description, setDescription] = useState(() => htmlToText(page.content_hr ?? ""));
  useAutosave(
    description,
    async (v) => {
      await check(supabase().from("pages").update({ content_hr: textToHtml(v) }).eq("id", id));
      markDirty({ table: "pages", id });
    },
    1500,
  );

  async function removeGallery() {
    if (!confirm(`Obrisati galeriju „${title || "bez naslova"}” sa svim slikama?\n\nMožete je vratiti s početne stranice (dolje, „Obrisane stranice”).`))
      return;
    try {
      await check(supabase().from("pages").update({ deleted_at: new Date().toISOString() }).eq("id", id));
      await revalidate();
      router.push(backHref);
    } catch (e) {
      console.error(e);
      alert("Nije uspjelo. Provjerite internet i pokušajte ponovno.");
    }
  }

  return (
    <article className="page page-editing">
      <div className="editor-top">
        <Link href={backHref} className="back-link">
          ← {parent?.title_hr ?? "Natrag"}
        </Link>
        <TranslationsButton pageId={id} isGallery />
      </div>

      <p className="gallery-label">🖼️ Galerija</p>
      <input
        className="edit-title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Naziv galerije"
        aria-label="Naziv galerije"
      />
      <textarea
        className="gallery-description"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="Dodaj opis galerije…"
        rows={3}
        aria-label="Opis galerije"
      />

      <ImagesEditor pageId={id} initialImages={images} />

      <div className="danger-zone">
        <button className="edit-danger" onClick={removeGallery}>
          🗑️ Obriši ovu galeriju
        </button>
      </div>
    </article>
  );
}
