// Called by edit mode: refresh the public site and translate rows whose Croatian text changed.
import { revalidateTag } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { CONTENT_TAG } from "@/lib/data";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/shared";
import { TARGET_LANGS, translate, translationEnabled } from "@/lib/translate";

// [field, isHtml] per table
const TRANSLATABLE = {
  pages: [
    ["title", false],
    ["content", true],
  ],
  images: [["description", false]],
} as const;
const MAX_ROWS = 200;
type Table = keyof typeof TRANSLATABLE;

export async function POST(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) return Response.json({ error: "Not signed in" }, { status: 401 });

  // Client acting as the editor: every write still goes through RLS.
  const sb = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: auth } = await sb.auth.getUser(token);
  if (!auth.user) return Response.json({ error: "Not signed in" }, { status: 401 });
  const { data: isAdmin } = await sb.rpc("is_admin");
  if (!isAdmin) return Response.json({ error: "Forbidden" }, { status: 403 });

  const body = (await req.json().catch(() => ({}))) as { translate?: { table: Table; id: string }[] };
  const rows = (Array.isArray(body.translate) ? body.translate : [])
    .filter((r) => r && r.table in TRANSLATABLE && typeof r.id === "string")
    .slice(0, MAX_ROWS);
  let translated = 0;
  const errors: string[] = [];

  if (translationEnabled()) {
    for (const { table, id } of rows) {
      try {
        const { data: row } = await sb.from(table).select("*").eq("id", id).single();
        if (!row || row.translation_locked) continue;
        const fields = TRANSLATABLE[table];
        const updates: Record<string, string> = {};
        for (const lang of TARGET_LANGS) {
          for (const [field, html] of fields) {
            const [text] = await translate([row[`${field}_hr`] ?? ""], lang, html);
            updates[`${field}_${lang}`] = text;
          }
        }
        const { error } = await sb.from(table).update(updates).eq("id", id);
        if (error) throw error;
        translated++;
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        errors.push(`${table}/${id}: ${message}`);
        console.error("Translation failed:", table, id, message);
      }
    }
  }

  revalidateTag(CONTENT_TAG, { expire: 0 });
  return Response.json({ ok: true, translated, errors });
}
