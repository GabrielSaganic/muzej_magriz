// Called once a day by Vercel Cron (see vercel.json) so a Free-plan Supabase
// project is never paused for inactivity. Harmless on the Pro plan.
import { connection } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/shared";

export async function GET(req: Request) {
  await connection();
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Forbidden", { status: 401 });
  }
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return Response.json({ ok: false, error: "Supabase is not configured" });
  const sb = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const { error } = await sb.from("pages").select("id").limit(1);
  return Response.json({ ok: !error, error: error?.message });
}
