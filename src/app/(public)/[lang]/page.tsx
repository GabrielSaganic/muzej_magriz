import Link from "next/link";
import { STRINGS, isLang, localized, type Lang } from "@/lib/i18n";
import { getPages } from "@/lib/data";
import { stripHtml } from "@/lib/html";
import { imageUrl, type PageSummary } from "@/lib/shared";
import { EditableHome } from "@/components/edit/EditBar";

const EXCERPT_LENGTH = 320;

const decodeEntities = (s: string) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");

/** The first paragraphs of a page's text, cut at a word. */
function excerpt(html: string): string {
  const paragraphs = [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map((m) => decodeEntities(stripHtml(m[1]))).filter(Boolean);
  const text = paragraphs.join(" ");
  if (text.length <= EXCERPT_LENGTH) return text;
  return text.slice(0, text.lastIndexOf(" ", EXCERPT_LENGTH)).replace(/[,.;:–-]$/, "") + "…";
}

/** One post on the home page, laid out like a room in an exhibition: number, picture, story. */
function Exhibit({ page, number, galleries, lang }: { page: PageSummary; number: number; galleries: PageSummary[]; lang: Lang }) {
  const t = STRINGS[lang];
  const href = `/${lang}/${page.slug}`;
  const title = localized(page, "title", lang);
  const text = excerpt(localized(page, "content", lang));

  return (
    <article className={`exhibit ${page.cover_large ? "" : "no-image"}`}>
      {page.cover_large && (
        <Link href={href} className="exhibit-image" tabIndex={-1} aria-hidden>
          <img src={imageUrl(page.cover_large)} alt="" loading="lazy" />
        </Link>
      )}
      <div className="exhibit-text">
        <span className="exhibit-number">{String(number).padStart(2, "0")}</span>
        <h2>
          <Link href={href}>{title}</Link>
        </h2>
        {text && <p>{text}</p>}
        {galleries.length > 0 && (
          <ul className="exhibit-galleries" aria-label={t.galleries}>
            {galleries.map((g) => (
              <li key={g.id}>
                <Link href={`/${lang}/${g.slug}`} title={localized(g, "title", lang)}>
                  {g.cover_thumb ? (
                    <img src={imageUrl(g.cover_thumb)} alt="" loading="lazy" />
                  ) : (
                    <span className="no-thumb">🖼️</span>
                  )}
                  <span>{localized(g, "title", lang)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Link href={href} className="exhibit-more">
          {t.readMore} <span aria-hidden>→</span>
        </Link>
      </div>
    </article>
  );
}

export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang: l } = await params;
  const lang = isLang(l) ? l : "hr";
  const t = STRINGS[lang];
  const pages = await getPages();
  const posts = pages.filter((p) => !p.parent_id);
  // empty galleries are not shown to visitors
  const galleriesOf = (id: string) => pages.filter((p) => p.parent_id === id && p.image_count > 0);

  return (
    <>
      {/* always the same picture: the distillery (public/hero.webp) */}
      <section className="hero" style={{ backgroundImage: "url('/hero.webp')" }}>
        <div className="hero-inner">
          <span className="eyebrow">Martinšćica · Cres</span>
          <h1>{t.heroTitle}</h1>
          <p>{t.heroDescription}</p>
          <a href="#main" className="see-more">
            {t.seeMore}
            <span className="arrow-down" />
          </a>
        </div>
      </section>

      <EditableHome>
        <main id="main" className="main">
          {posts.length === 0 ? (
            <p className="empty">{t.empty}</p>
          ) : (
            <div className="exhibits">
              {posts.map((p, i) => (
                <Exhibit key={p.id} page={p} number={i + 1} galleries={galleriesOf(p.id)} lang={lang} />
              ))}
            </div>
          )}
        </main>
      </EditableHome>
    </>
  );
}
