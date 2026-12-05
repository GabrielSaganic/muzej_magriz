// Poziva ga admin panel nakon spremanja: osvježi javnu stranicu i (po želji) prevedi zapis.
import { revalidateTag } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { TAG } from "@/lib/podaci";
import { prevedi, prijevodUkljucen, type CiljniJezik } from "@/lib/prijevod";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/zajednicko";

const POLJA = {
  clanci: [
    ["naslov", false],
    ["sadrzaj", true],
  ],
  galerije: [
    ["naziv", false],
    ["opis", false],
  ],
  slike: [["opis", false]],
} as const;
type Tablica = keyof typeof POLJA;

export async function POST(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) return Response.json({ greska: "Niste prijavljeni" }, { status: 401 });

  // Klijent s korisnikovim tokenom: sva pisanja prolaze kroz RLS kao taj urednik.
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: korisnik } = await sb.auth.getUser(token);
  if (!korisnik.user) return Response.json({ greska: "Niste prijavljeni" }, { status: 401 });
  const { data: jeUrednik } = await sb.rpc("je_urednik");
  if (!jeUrednik) return Response.json({ greska: "Nemate prava" }, { status: 403 });

  const tijelo = (await req.json().catch(() => ({}))) as { prevedi?: { tablica: Tablica; id: string } };
  let prevedeno = false;
  let greskaPrijevoda: string | undefined;

  if (tijelo.prevedi && prijevodUkljucen() && tijelo.prevedi.tablica in POLJA) {
    const { tablica, id } = tijelo.prevedi;
    const polja = POLJA[tablica];
    try {
      const { data: red } = await sb.from(tablica).select("*").eq("id", id).single();
      if (red && !red.prijevod_zakljucan) {
        const promjene: Record<string, string> = {};
        for (const jezik of ["en", "it", "de"] as CiljniJezik[]) {
          for (const [polje, html] of polja) {
            const [t] = await prevedi([red[`${polje}_hr`] ?? ""], jezik, html);
            promjene[`${polje}_${jezik}`] = t;
          }
        }
        const { error } = await sb.from(tablica).update(promjene).eq("id", id);
        if (error) throw error;
        prevedeno = true;
      }
    } catch (e) {
      greskaPrijevoda = e instanceof Error ? e.message : String(e);
      console.error("Prijevod nije uspio:", greskaPrijevoda);
    }
  }

  revalidateTag(TAG, { expire: 0 });
  return Response.json({ ok: true, prevedeno, greskaPrijevoda });
}
