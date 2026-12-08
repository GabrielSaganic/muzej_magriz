import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { STRINGS, isLang, localized } from "@/lib/i18n";
import { sanitizePage, stripHtml } from "@/lib/html";
import { getPage, getPages } from "@/lib/data";
import { imageUrl } from "@/lib/shared";
import { GalleryGrid } from "@/components/public/GalleryGrid";
import { EditablePage } from "@/components/edit/EditBar";

// Cache Components requires at least one param; "_" is a placeholder that 404s.
export async function generateStaticParams() {
  const pages = await getPages();
  return [{ slug: "_" }, ...pages.map((p) => ({ slug: p.slug }))];
}

export async function generateMetadata({ params }: PageProps<"/[lang]/[slug]">): Promise<Metadata> {
  const { lang: l, slug } = await params;
  const lang = isLang(l) ? l : "hr";
  const result = await getPage(slug);
  if (!result) return {};
  return {
    title: localized(result.page, "title", lang),
    description: stripHtml(localized(result.page, "content", lang)).slice(0, 160) || undefined,
  };
}

async function PageContent({ params }: Pick<PageProps<"/[lang]/[slug]">, "params">) {
  const { lang: l, slug } = await params;
  const lang = isLang(l) ? l : "hr";
  const t = STRINGS[lang];
  const result = await getPage(slug);
  if (!result) notFound();
  const { page, images, galleries, parent } = result;
  const content = localized(page, "content", lang);
  const gridImages = images.map((img) => ({
    thumb: imageUrl(img.thumb_path),
    large: imageUrl(img.path),
    width: img.width,
    height: img.height,
    description: localized(img, "description", lang),
  }));

  // a gallery: title and pictures only
  if (page.parent_id)
    return (
      <EditablePage pageId={page.id}>
        <article className="page">
          <Link href={parent ? `/${lang}/${parent.slug}` : `/${lang}`} className="back-link">
            ← {parent ? localized(parent, "title", lang) : t.back}
          </Link>
          <span className="gallery-eyebrow">
            {t.gallery} · {images.length} {t.photos}
          </span>
          <h1>{localized(page, "title", lang)}</h1>
          {content && <div className="page-body gallery-intro" dangerouslySetInnerHTML={{ __html: sanitizePage(content) }} />}
          {gridImages.length > 0 && <GalleryGrid images={gridImages} zoomHint={t.zoomHint} />}
        </article>
      </EditablePage>
    );

  // a post: main picture, text, galleries
  const [cover] = images;
  const visibleGalleries = galleries.filter((g) => g.image_count > 0);
  return (
    <EditablePage pageId={page.id}>
      <article className="page">
        <Link href={`/${lang}`} className="back-link">
          ← {t.back}
        </Link>
        <h1>{localized(page, "title", lang)}</h1>
        {cover && <img className="page-cover" src={imageUrl(cover.path)} alt={localized(cover, "description", lang)} />}
        {content && <div className="page-body" dangerouslySetInnerHTML={{ __html: sanitizePage(content) }} />}
        {visibleGalleries.length > 0 && (
          <section className="page-galleries">
            <h2 className="section-title">{t.galleries}</h2>
            <div className="card-grid">
              {visibleGalleries.map((g) => (
                <Link key={g.id} href={`/${lang}/${g.slug}`} className="card">
                  {g.cover_thumb ? (
                    <img src={imageUrl(g.cover_thumb)} alt="" loading="lazy" />
                  ) : (
                    <div className="card-placeholder">🖼️</div>
                  )}
                  <div className="card-body">
                    <h3>{localized(g, "title", lang)}</h3>
                    <span className="count">
                      {g.image_count} {t.photos}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </article>
    </EditablePage>
  );
}

export default function PagePage(props: PageProps<"/[lang]/[slug]">) {
  return (
    <Suspense fallback={<div className="loading" />}>
      <PageContent params={props.params} />
    </Suspense>
  );
}
