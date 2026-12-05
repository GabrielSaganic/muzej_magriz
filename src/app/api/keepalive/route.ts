// Vercel Cron ga zove jednom dnevno (vidi vercel.json) da se besplatni
// Supabase projekt ne pauzira zbog neaktivnosti. Na Pro planu nije potrebno, ali ne smeta.
import { connection } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/zajednicko";

export async function GET(req: Request) {
  await connection();
  const tajna = process.env.CRON_SECRET;
  if (tajna && req.headers.get("authorization") !== `Bearer ${tajna}`) {
    return new Response("Zabranjeno", { status: 401 });
  }
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { error } = await sb.from("galerije").select("id").limit(1);
  return Response.json({ ok: !error, greska: error?.message });
}
