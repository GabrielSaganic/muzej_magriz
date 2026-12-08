import type { Metadata } from "next";
import { Fraunces, Inter } from "next/font/google";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LANGS, STRINGS, isLang, localized } from "@/lib/i18n";
import { getPages } from "@/lib/data";
import { LanguageSwitcher, NavLink, Sidebar } from "@/components/public/Navigation";
import { EditProvider } from "@/components/edit/EditContext";
import { EditBar } from "@/components/edit/EditBar";
import "../public.css";
import "../edit.css";

const sans = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-sans" });
const serif = Fraunces({ subsets: ["latin", "latin-ext"], variable: "--font-serif" });

export function generateStaticParams() {
  return LANGS.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  const t = STRINGS[isLang(lang) ? lang : "hr"];
  return { title: { default: t.heroTitle, template: `%s · Magriž` }, description: t.heroDescription };
}

export default async function PublicLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = STRINGS[lang];
  const pages = await getPages();

  return (
    <html lang={lang}>
      <body className={`${sans.variable} ${serif.variable}`} suppressHydrationWarning>
        <EditProvider>
          <Sidebar
            title={t.navigation}
            brand={
              <Link href={`/${lang}`} className="brand">
                <span className="brand-kicker">{t.association}</span>
                <span className="brand-name">Magriž</span>
                <span className="brand-place">Martinšćica · Cres</span>
              </Link>
            }
          >
            <ul className="nav-list">
              <li>
                <NavLink href={`/${lang}`}>{t.home}</NavLink>
              </li>
              {pages
                .filter((p) => !p.parent_id)
                .map((p) => (
                  <li key={p.id}>
                    <NavLink href={`/${lang}/${p.slug}`}>{localized(p, "title", lang)}</NavLink>
                  </li>
                ))}
            </ul>
            <Link href="/admin" className="admin-link">
              🔑 Admin
            </Link>
          </Sidebar>
          <div className="content">
            {children}
            <footer className="site-footer">
              <span className="footer-name">Magriž</span>
              <span>
                {t.heroTitle} · Martinšćica, Cres
              </span>
            </footer>
          </div>
          <LanguageSwitcher />
          <EditBar />
        </EditProvider>
      </body>
    </html>
  );
}
