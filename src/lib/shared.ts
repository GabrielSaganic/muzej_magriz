// Shared between server and browser.

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
// Supabase's current name is "publishable key"; the legacy "anon key" works the same way.
export const SUPABASE_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const BUCKET = "images";
/** Where the browser keeps the editor's login. */
export const AUTH_STORAGE_KEY = "magriz-auth";
/** Set while the admin is in edit mode (for this browser tab). */
export const EDITING_STORAGE_KEY = "magriz-editing";

export function imageUrl(path: string): string {
  return `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}`;
}

/** "Stare slike Martinšćice" → "stare-slike-martinscice" */
export function slugify(text: string): string {
  const s = text
    .toLowerCase()
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return s || "untitled";
}

export type Page = {
  id: string;
  slug: string;
  title_hr: string;
  title_en: string | null;
  title_it: string | null;
  title_de: string | null;
  content_hr: string;
  content_en: string | null;
  content_it: string | null;
  content_de: string | null;
  published: boolean; // always true now; kept because the database's visitor rules use it
  position: number;
  /** null: a post on the home page; set: a gallery under that post (title + images only) */
  parent_id: string | null;
  deleted_at: string | null;
  updated_at: string;
};

/** A page plus its cover image and image count (the `pages_overview` view). */
export type PageSummary = Page & { image_count: number; cover_thumb: string | null; cover_large: string | null };

export type PageImage = {
  id: string;
  page_id: string;
  path: string;
  thumb_path: string;
  width: number | null;
  height: number | null;
  description_hr: string;
  description_en: string | null;
  description_it: string | null;
  description_de: string | null;
  position: number;
  deleted_at: string | null;
};



/** Plain text (paragraphs separated by an empty line) → simple HTML, as stored in `content_*`. */
export function textToHtml(text: string): string {
  const escape = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escape(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

/** Simple HTML → plain text for a text box (the reverse of textToHtml). */
export function htmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|h[1-6]|li)>\s*/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
