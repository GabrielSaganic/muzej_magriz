// Čišćenje HTML-a članka prije prikaza i prilagodba poveznica na galerije.
import sanitizeHtml from "sanitize-html";
import type { Jezik } from "./jezici";

export function ocistiClanak(html: string, jezik: Jezik): string {
  const cisto = sanitizeHtml(html, {
    allowedTags: ["p", "br", "h2", "h3", "strong", "b", "em", "i", "u", "s", "ul", "ol", "li", "blockquote", "a", "img", "hr"],
    allowedAttributes: {
      a: ["href", "class", "data-galerija", "target", "rel"],
      img: ["src", "alt", "width", "height"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: { img: ["https"] },
  });
  // Poveznice na galerije spremaju se kao /galerija/<slug>; dodaj jezik.
  return cisto.replace(/href="\/galerija\//g, `href="/${jezik}/galerija/`).replace(/<img /g, '<img loading="lazy" ');
}

export function cistiTekst(html: string): string {
  return sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} }).replace(/\s+/g, " ").trim();
}
