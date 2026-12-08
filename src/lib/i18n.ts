export const LANGS = ["hr", "en", "it", "de"] as const;
export type Lang = (typeof LANGS)[number];

export function isLang(x: string): x is Lang {
  return (LANGS as readonly string[]).includes(x);
}

export const LANG_LABELS: Record<Lang, string> = { hr: "🇭🇷 HR", en: "🇬🇧 EN", it: "🇮🇹 IT", de: "🇩🇪 DE" };

/** Return `<field>_<lang>`, falling back to Croatian when there is no translation. */
export function localized<T extends object>(row: T, field: string, lang: Lang): string {
  const r = row as Record<string, unknown>;
  const value = r[`${field}_${lang}`];
  if (typeof value === "string" && value.trim()) return value;
  return (r[`${field}_hr`] as string) ?? "";
}

type Strings = {
  heroTitle: string;
  heroDescription: string;
  seeMore: string;
  home: string;
  back: string;
  photos: string;
  readMore: string;
  galleries: string;
  association: string;
  gallery: string;
  zoomHint: string;
  empty: string;
  navigation: string;
  notFound: string;
};

export const STRINGS: Record<Lang, Strings> = {
  hr: {
    heroTitle: "Zavičajna udruga Magriž Martinščića",
    heroDescription: "Promicanje vrijednosti i održivi razvoj Martinšćice i Cresa.",
    seeMore: "Vidi više",
    home: "Početna",
    back: "Natrag",
    photos: "slika",
    readMore: "Pročitaj više",
    galleries: "Galerije",
    association: "Zavičajna udruga",
    gallery: "Galerija",
    zoomHint: "kliknite sliku za povećanje",
    empty: "Ovdje još nema sadržaja.",
    navigation: "Navigacija",
    notFound: "Stranica nije pronađena",
  },
  en: {
    heroTitle: "Homeland association Magriž Martinščića",
    heroDescription: "Promoting values. Advancing sustainable development of Martinšćica and Cres.",
    seeMore: "See more",
    home: "Home",
    back: "Back",
    photos: "photos",
    readMore: "Read more",
    galleries: "Galleries",
    association: "Homeland association",
    gallery: "Gallery",
    zoomHint: "click the picture to zoom in",
    empty: "No content yet.",
    navigation: "Navigation",
    notFound: "Page not found",
  },
  it: {
    heroTitle: "Associazione della Patria Magriž Martinščića",
    heroDescription: "Promuovere i valori. Sviluppo sostenibile di Martinšćica e Cres.",
    seeMore: "Vedi altro",
    home: "Inizio",
    back: "Indietro",
    photos: "foto",
    readMore: "Leggi di più",
    galleries: "Gallerie",
    association: "Associazione della Patria",
    gallery: "Galleria",
    zoomHint: "clicca sull'immagine per ingrandire",
    empty: "Nessun contenuto.",
    navigation: "Navigazione",
    notFound: "Pagina non trovata",
  },
  de: {
    heroTitle: "Heimatverband Magriž Martinščića",
    heroDescription: "Werte fördern. Nachhaltige Entwicklung von Martinšćica und Cres stärken.",
    seeMore: "Mehr sehen",
    home: "Startseite",
    back: "Zurück",
    photos: "Bilder",
    readMore: "Weiterlesen",
    galleries: "Galerien",
    association: "Heimatverband",
    gallery: "Galerie",
    zoomHint: "zum Vergrößern auf das Bild klicken",
    empty: "Noch keine Inhalte.",
    navigation: "Navigation",
    notFound: "Seite nicht gefunden",
  },
};
