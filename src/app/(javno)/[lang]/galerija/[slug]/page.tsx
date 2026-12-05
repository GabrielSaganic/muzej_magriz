import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TEKSTOVI, jeJezik, prevedeno } from "@/lib/jezici";
import { dohvatiGalerije, dohvatiGaleriju } from "@/lib/podaci";
import { urlSlike } from "@/lib/zajednicko";
import { Pregled } from "@/components/javno/Pregled";

export async function generateStaticParams() {
  const galerije = await dohvatiGalerije();
  return [{ slug: "_" }, ...galerije.map((g) => ({ slug: g.slug }))];
}

export async function generateMetadata({ params }: PageProps<"/[lang]/galerija/[slug]">): Promise<Metadata> {
  const { lang: l, slug } = await params;
  const lang = jeJezik(l) ? l : "hr";
  const r = await dohvatiGaleriju(slug);
  if (!r) return {};
  return { title: prevedeno(r.galerija, "naziv", lang) };
}

async function Sadrzaj({ params }: Pick<PageProps<"/[lang]/galerija/[slug]">, "params">) {
  const { lang: l, slug } = await params;
  const lang = jeJezik(l) ? l : "hr";
  const t = TEKSTOVI[lang];
  const r = await dohvatiGaleriju(slug);
  if (!r) notFound();
  const { galerija, slike } = r;
  const opis = prevedeno(galerija, "opis", lang);

  return (
    <div className="galerija">
      <Link href={`/${lang}`} className="natrag">
        ← {t.natrag}
      </Link>
      <h1>{prevedeno(galerija, "naziv", lang)}</h1>
      {opis && <p className="galerija-opis">{opis}</p>}
      <Pregled
        slike={slike.map((s) => ({
          mala: urlSlike(s.putanja_mala),
          velika: urlSlike(s.putanja),
          sirina: s.sirina,
          visina: s.visina,
          opis: prevedeno(s, "opis", lang),
        }))}
      />
    </div>
  );
}

export default function GalerijaStranica(props: PageProps<"/[lang]/galerija/[slug]">) {
  return (
    <Suspense fallback={<div className="ucitavanje" />}>
      <Sadrzaj params={props.params} />
    </Suspense>
  );
}
