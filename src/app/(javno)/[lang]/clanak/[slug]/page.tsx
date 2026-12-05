import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TEKSTOVI, jeJezik, prevedeno } from "@/lib/jezici";
import { cistiTekst, ocistiClanak } from "@/lib/html";
import { dohvatiClanak, dohvatiClanke } from "@/lib/podaci";

// Cache Components traži barem jedan parametar; "_" je rezervirano mjesto.
export async function generateStaticParams() {
  const clanci = await dohvatiClanke();
  return [{ slug: "_" }, ...clanci.map((c) => ({ slug: c.slug }))];
}

export async function generateMetadata({ params }: PageProps<"/[lang]/clanak/[slug]">): Promise<Metadata> {
  const { lang: l, slug } = await params;
  const lang = jeJezik(l) ? l : "hr";
  const c = await dohvatiClanak(slug);
  if (!c) return {};
  return {
    title: prevedeno(c, "naslov", lang),
    description: cistiTekst(prevedeno(c, "sadrzaj", lang)).slice(0, 160),
  };
}

async function Sadrzaj({ params }: Pick<PageProps<"/[lang]/clanak/[slug]">, "params">) {
  const { lang: l, slug } = await params;
  const lang = jeJezik(l) ? l : "hr";
  const t = TEKSTOVI[lang];
  const c = await dohvatiClanak(slug);
  if (!c) notFound();

  return (
    <article className="clanak">
      <Link href={`/${lang}`} className="natrag">
        ← {t.natrag}
      </Link>
      <h1>{prevedeno(c, "naslov", lang)}</h1>
      <div className="clanak-tekst" dangerouslySetInnerHTML={{ __html: ocistiClanak(prevedeno(c, "sadrzaj", lang), lang) }} />
    </article>
  );
}

export default function ClanakStranica(props: PageProps<"/[lang]/clanak/[slug]">) {
  return (
    <Suspense fallback={<div className="ucitavanje" />}>
      <Sadrzaj params={props.params} />
    </Suspense>
  );
}
