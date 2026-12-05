# Muzej Magriž

Web stranica Zavičajne udruge Magriž Martinščića: članci i galerije slika na 4 jezika (HR/EN/IT/DE),
s jednostavnim panelom za uređivanje na `/admin`.

- **Next.js 16** na **Vercelu** (Hobby)
- **Supabase**: baza, prijava i spremište slika (Free za demo, Pro za pravi rad)
- **DeepL**: automatski prijevod (urednik piše samo na hrvatskom)

## Postavljanje (jednom)

### 1. Supabase

1. Napravi projekt na [supabase.com](https://supabase.com) (regija: Frankfurt).
2. **SQL Editor** → zalijepi i pokreni `supabase/migrations/001_pocetak.sql`.
3. **Authentication → Sign In / Providers → Email**: isključi _Allow new users to sign up_.
4. **Authentication → Users → Add user**: upiši email i lozinku urednika (označi _Auto Confirm_).
5. **SQL Editor**: upiši ga kao urednika:
   ```sql
   insert into urednici (user_id, ime)
   select id, 'Ime Prezime' from auth.users where email = 'urednik@primjer.hr';
   ```
6. Isto napravi i za sebe da možeš testirati.

### 2. Lokalno

```bash
cp env.primjer .env.local   # upiši ključeve iz Supabase → Project Settings → API
npm install
npm run dev                 # http://localhost:3000  i  http://localhost:3000/admin
```

### 3. Vercel

1. Uvezi GitHub repozitorij na [vercel.com/new](https://vercel.com/new).
2. Upiši varijable iz `env.primjer` **osim** `SUPABASE_SERVICE_ROLE_KEY`.
3. Deploy. Cron `/api/keepalive` jednom dnevno "budi" bazu da se besplatni Supabase ne pauzira.

## Uvoz postojećih slika

Slike složi po mapama (ime mape = ime galerije, `slika.txt` uz `slika.jpg` = opis):

```bash
npm run uvoz -- ./uvoz --suho        # samo pokaži što bi napravio
npm run uvoz -- ./uvoz --limit 20    # demo: najviše 20 slika po galeriji
npm run uvoz -- ./uvoz               # sve
```

Šalju se samo smanjene verzije (2000px + 500px WebP). **Originale čuvaj na disku i backupu.**
Skripta se može ponoviti jer preskače već uvezene slike.

## Free → Pro

Kod se ne mijenja. U Supabaseu: **Organization → Billing → Upgrade to Pro**. Nakon toga:

- spremište slika: 1 GB → 100 GB
- nema više pauziranja (cron može ostati)
- dnevni automatski backup baze

## Kako radi

| Dio                       | Gdje                                                                                |
| ------------------------- | ----------------------------------------------------------------------------------- |
| Javna stranica            | `src/app/(javno)/[lang]/…`, keširano                                                |
| Admin panel               | `src/app/admin` + `src/components/admin` (sve u pregledniku)                        |
| Sigurnost                 | RLS u bazi: piše samo onaj tko je u tablici `urednici`                              |
| Smanjivanje slika         | u pregledniku prije slanja (`src/lib/admin.ts`)                                     |
| Osvježavanje i prijevod   | `POST /api/osvjezi` nakon svakog spremanja                                          |
| Ručna korekcija prijevoda | u Supabase Table Editoru ispravi `*_en/_it/_de` i stavi `prijevod_zakljucan = true` |
| Obrisano                  | ide u Koš (`izbrisano_at`), može se vratiti iz admina                               |
