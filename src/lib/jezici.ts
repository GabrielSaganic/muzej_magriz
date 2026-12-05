export const JEZICI = ["hr", "en", "it", "de"] as const;
export type Jezik = (typeof JEZICI)[number];

export function jeJezik(x: string): x is Jezik {
  return (JEZICI as readonly string[]).includes(x);
}

export const ZASTAVE: Record<Jezik, string> = { hr: "🇭🇷 HR", en: "🇬🇧 EN", it: "🇮🇹 IT", de: "🇩🇪 DE" };

/** Vrati tekst na traženom jeziku; ako prijevoda nema, hrvatski. */
export function prevedeno<T extends object>(red: T, polje: string, jezik: Jezik): string {
  const r = red as Record<string, unknown>;
  const v = r[`${polje}_${jezik}`];
  if (typeof v === "string" && v.trim()) return v;
  return (r[`${polje}_hr`] as string) ?? "";
}

export const TEKSTOVI: Record<Jezik, Record<string, string>> = {
  hr: {
    heroNaslov: "Zavičajna udruga Magriž Martinščića",
    heroOpis: "Promicanje vrijednosti i održivi razvoj Martinšćice i Cresa.",
    vidiVise: "Vidi više",
    pocetna: "Početna",
    clanci: "Članci",
    galerije: "Galerije",
    natrag: "Natrag",
    pogledajGaleriju: "Pogledaj galeriju",
    slika: "slika",
    nemaNista: "Ovdje još nema sadržaja.",
    nijePronadeno: "Stranica nije pronađena.",
    navigacija: "Navigacija",
  },
  en: {
    heroNaslov: "Homeland association Magriž Martinščića",
    heroOpis: "Promoting values. Advancing sustainable development of Martinšćica and Cres.",
    vidiVise: "See more",
    pocetna: "Home",
    clanci: "Articles",
    galerije: "Galleries",
    natrag: "Back",
    pogledajGaleriju: "View gallery",
    slika: "photos",
    nemaNista: "No content yet.",
    nijePronadeno: "Page not found.",
    navigacija: "Navigation",
  },
  it: {
    heroNaslov: "Associazione della Patria Magriž Martinščića",
    heroOpis: "Promuovere i valori. Sviluppo sostenibile di Martinšćica e Cres.",
    vidiVise: "Vedi altro",
    pocetna: "Inizio",
    clanci: "Articoli",
    galerije: "Gallerie",
    natrag: "Indietro",
    pogledajGaleriju: "Vedi la galleria",
    slika: "foto",
    nemaNista: "Nessun contenuto.",
    nijePronadeno: "Pagina non trovata.",
    navigacija: "Navigazione",
  },
  de: {
    heroNaslov: "Heimatverband Magriž Martinščića",
    heroOpis: "Werte fördern. Nachhaltige Entwicklung von Martinšćica und Cres stärken.",
    vidiVise: "Mehr sehen",
    pocetna: "Startseite",
    clanci: "Artikel",
    galerije: "Galerien",
    natrag: "Zurück",
    pogledajGaleriju: "Galerie ansehen",
    slika: "Bilder",
    nemaNista: "Noch keine Inhalte.",
    nijePronadeno: "Seite nicht gefunden.",
    navigacija: "Navigation",
  },
};
