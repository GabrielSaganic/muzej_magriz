import type { Metadata } from "next";
import { Poppins } from "next/font/google";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JEZICI, TEKSTOVI, jeJezik, prevedeno } from "@/lib/jezici";
import { dohvatiClanke, dohvatiGalerije } from "@/lib/podaci";
import { IzborJezika, Izbornik } from "@/components/javno/Navigacija";
import "../javno.css";

const poppins = Poppins({ subsets: ["latin", "latin-ext"], weight: ["300", "400", "500", "600", "700"] });

export function generateStaticParams() {
  return JEZICI.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  const t = TEKSTOVI[jeJezik(lang) ? lang : "hr"];
  return { title: { default: t.heroNaslov, template: `%s · Magriž` }, description: t.heroOpis };
}

export default async function JavniLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!jeJezik(lang)) notFound();
  const t = TEKSTOVI[lang];
  const [clanci, galerije] = await Promise.all([dohvatiClanke(), dohvatiGalerije()]);

  return (
    <html lang={lang}>
      <body className={poppins.className}>
        <Izbornik naslov={t.navigacija}>
          <ul className="nav-lista">
            <li>
              <Link href={`/${lang}`}>{t.pocetna}</Link>
            </li>
            {clanci.length > 0 && <li className="nav-naslov">{t.clanci}</li>}
            {clanci.map((c) => (
              <li key={c.id}>
                <Link href={`/${lang}/clanak/${c.slug}`}>{prevedeno(c, "naslov", lang)}</Link>
              </li>
            ))}
            {galerije.length > 0 && <li className="nav-naslov">{t.galerije}</li>}
            {galerije.map((g) => (
              <li key={g.id}>
                <Link href={`/${lang}/galerija/${g.slug}`}>{prevedeno(g, "naziv", lang)}</Link>
              </li>
            ))}
          </ul>
        </Izbornik>
        <div className="sadrzaj">{children}</div>
        <IzborJezika />
      </body>
    </html>
  );
}
