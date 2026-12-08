// Content reads for the public site (cached; refreshed via /api/revalidate).
import { cacheLife, cacheTag } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, type Page, type PageImage, type PageSummary } from "./shared";

export const CONTENT_TAG = "content";
const PAGE_SIZE = 1000; // Supabase returns at most 1000 rows per request

function client() {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return null;
  return createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
}

/** Published pages in display order (RLS hides unpublished and deleted ones). */
export async function getPages(): Promise<PageSummary[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CONTENT_TAG);
  const sb = client();
  if (!sb) return [];
  const { data } = await sb
    .from("pages_overview")
    .select(
      "id, slug, title_hr, title_en, title_it, title_de, content_hr, content_en, content_it, content_de, position, parent_id, image_count, cover_thumb, cover_large",
    )
    .order("position")
    .order("created_at");
  return (data ?? []) as PageSummary[];
}

export type PageWithRelations = {
  page: Page;
  images: PageImage[];
  /** galleries under a post */
  galleries: PageSummary[];
  /** the post a gallery belongs to */
  parent: Pick<Page, "slug" | "title_hr" | "title_en" | "title_it" | "title_de"> | null;
};

export async function getPage(slug: string): Promise<PageWithRelations | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(CONTENT_TAG);
  const sb = client();
  if (!sb) return null;
  const { data: page } = await sb.from("pages").select("*").eq("slug", slug).maybeSingle();
  if (!page) return null;
  const images: PageImage[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data } = await sb
      .from("images")
      .select("*")
      .eq("page_id", page.id)
      .order("position")
      .order("created_at")
      .range(from, from + PAGE_SIZE - 1);
    images.push(...(data ?? []));
    if (!data || data.length < PAGE_SIZE) break;
  }
  const [{ data: galleries }, { data: parent }] = await Promise.all([
    sb.from("pages_overview").select("*").eq("parent_id", page.id).order("position").order("created_at"),
    page.parent_id
      ? sb.from("pages").select("slug, title_hr, title_en, title_it, title_de").eq("id", page.parent_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  return { page, images, galleries: (galleries ?? []) as PageSummary[], parent };
}
