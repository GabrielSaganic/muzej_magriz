// Names that DeepL must never translate (places, families, the association).
// Used by the site (src/lib/translate.ts) and by scripts/translate-all.mjs, so it is plain JavaScript.
// To protect another name, add it here in its basic form (nominative). Other Croatian cases
// (Martinšćice, Martinšćici, …) are recognised too and sent in the basic form, so the
// translation reads "in Martinšćica", not "in Martinšćici".

export const PROTECTED_NAMES = [
  // the association and the island
  "Magriž",
  "Martinšćica",
  "Cres",
  // villages and places nearby
  "Vidovići",
  "Vidošćani",
  "Grmov",
  "Miholašćica",
  "Stivan",
  "Kunčići",
  "Lubenice",
  "Osor",
  "Jakovčić",
  "Pojana",
  "Japlenca",
  // families and people
  "Linardić",
  "Štefanić",
  "Saganić",
  "Peritovi",
  "Spinčić",
  "Meštrić",
];

/** "Martinšćica" → "Martinšćic", so the pattern also matches Martinšćice, Martinšćici, … */
const stem = (name) => (name.length > 5 ? name.replace(/[aeiou]$/i, "") : name);
const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const NAME_PATTERN = new RegExp(
  `(?<![\\p{L}])(?:${PROTECTED_NAMES.map((n) => escapeRegExp(stem(n))).join("|")})\\p{L}*`,
  "gu",
);

/** "Martinšćici" → "Martinšćica" (the longest matching stem wins). */
function baseForm(word) {
  let best = null;
  for (const name of PROTECTED_NAMES) {
    if (word.startsWith(stem(name)) && (!best || stem(name).length > stem(best).length)) best = name;
  }
  return best ?? word;
}

const KEEP_OPEN = '<span translate="no">';
const KEEP_CLOSE = "</span>";
const escapeHtml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const decodeHtml = (s) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");

/**
 * Prepare a text for DeepL (always sent as HTML): protected names are wrapped in
 * <span translate="no">, which DeepL leaves untouched. Tags themselves are not changed.
 * @param {string} text
 * @param {boolean} isHtml
 * @returns {string}
 */
export function protectNames(text, isHtml) {
  const html = isHtml ? text : escapeHtml(text);
  return html
    .split(/(<[^>]*>)/)
    .map((part) => (part.startsWith("<") ? part : part.replace(NAME_PATTERN, (m) => KEEP_OPEN + baseForm(m) + KEEP_CLOSE)))
    .join("");
}

/**
 * Undo protectNames on DeepL's answer.
 * @param {string} translated
 * @param {boolean} isHtml
 * @returns {string}
 */
export function restoreNames(translated, isHtml) {
  const html = translated.replace(/<span translate="no">([\s\S]*?)<\/span>/g, "$1");
  return isHtml ? html : decodeHtml(html);
}
