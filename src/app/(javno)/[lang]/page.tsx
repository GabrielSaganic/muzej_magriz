import Link from "next/link";
import { TEKSTOVI, jeJezik, prevedeno } from "@/lib/jezici";
import { dohvatiClanke, dohvatiGalerije } from "@/lib/podaci";
import { urlSlike } from "@/lib/zajednicko";

export default async function Pocetna({ params }: PageProps<"/[lang]">) {
  const { lang: l } = await params;
  const lang = jeJezik(l) ? l : "hr";
  const t = TEKSTOVI[lang];
  const [clanci, galerije] = await Promise.all([dohvatiClanke(), dohvatiGalerije()]);
  const pozadina = galerije.find((g) => g.naslovnaVelika)?.naslovnaVelika;

  return (
    <>
      <section
        className="hero"
        style={
          pozadina
            ? { backgroundImage: `linear-gradient(rgba(0,0,0,.45), rgba(0,0,0,.75)), url('${urlSlike(pozadina)}')` }
            : undefined
        }
      >
        <h1>{t.heroNaslov}</h1>
        <p>{t.heroOpis}</p>
        <a href="#sadrzaj" className="vidi-vise">
          {t.vidiVise}
          <span className="strelica" />
        </a>
      </section>

      <main id="sadrzaj" className="glavni">
        {clanci.length === 0 && galerije.length === 0 && <p className="prazno">{t.nemaNista}</p>}

        {clanci.length > 0 && (
          <section>
            <h2 className="odjeljak">{t.clanci}</h2>
            <div className="mreza">
              {clanci.map((c) => (
                <Link key={c.id} href={`/${lang}/clanak/${c.slug}`} className="kartica">
                  {c.naslovna ? <img src={c.naslovna} alt="" loading="lazy" /> : <div className="kartica-prazna">📄</div>}
                  <div className="kartica-tekst">
                    <h3>{prevedeno(c, "naslov", lang)}</h3>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {galerije.length > 0 && (
          <section>
            <h2 className="odjeljak">{t.galerije}</h2>
            <div className="mreza">
              {galerije.map((g) => (
                <Link key={g.id} href={`/${lang}/galerija/${g.slug}`} className="kartica">
                  {g.naslovna ? (
                    <img src={urlSlike(g.naslovna)} alt="" loading="lazy" />
                  ) : (
                    <div className="kartica-prazna">🖼️</div>
                  )}
                  <div className="kartica-tekst">
                    <h3>{prevedeno(g, "naziv", lang)}</h3>
                    <span className="broj">
                      {g.broj} {t.slika}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>
    </>
  );
}
