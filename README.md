# Muzej Magriž

Website of the Magriž Martinščića homeland association in 4 languages (HR/EN/IT/DE).
Content is made of **posts** and **galleries**:

- a **post** (on the home page and in the menu): title, one main picture and text
- a **gallery** (under a post): title, an optional description and pictures, each with an optional description

Editors click **🔑 Admin** in the corner of the menu and sign in in a window over the current page,
which then turns editable. The login lasts only for that browser tab: closing it signs out.
**💾 Spremi** saves and translates but stays in edit mode; **Odjava** leaves it.
Everything is always visible to visitors (there is no "hidden" state).

- **Next.js 16** on **Vercel** (Hobby)
- **Supabase**: database, auth and image storage (Free for the demo, Pro for production)
- **DeepL**: automatic translation (the editor writes Croatian only)

## Setup (once)

### 1. Supabase

1. Create a project at [supabase.com](https://supabase.com) (region: Frankfurt).
2. **SQL Editor** → paste and run the files in `supabase/migrations/` in order (`001_…` to `005_…`).
3. **Authentication → Sign In / Providers → Email**: turn off _Allow new users to sign up_.
4. **Authentication → Users → Add user**: create an account for each editor (tick _Auto Confirm User_).
5. **Table Editor → users**: set `admin` to `true` for that account. Only admins can edit.

### 2. Local development

```bash
cp env.example .env.local   # fill in keys from Supabase → Project Settings → API Keys
npm install
npm run dev                 # http://localhost:3000
```

### 3. Vercel

1. Import the GitHub repository at [vercel.com/new](https://vercel.com/new).
2. Add the variables from `env.example` **except** `SUPABASE_SERVICE_ROLE_KEY`.
3. Deploy. The `/api/keepalive` cron pings the database daily so a Free-plan project is never paused.

## Importing existing images

Arrange images in folders (folder name = post title, `photo.txt` next to `photo.jpg` = description,
`description.txt` = post text). Each folder becomes a post on the home page.

```bash
npm run import-images -- ./import --dry-run    # only show what would happen
npm run import-images -- ./import --limit 20   # demo: at most 20 images per page
npm run import-images -- ./import              # everything
```

Only resized versions are uploaded (2000px + 500px WebP). **Keep the originals on disk and in a backup.**
The script can be re-run; already imported images are skipped.

## Free → Pro

No code changes. In Supabase: **Organization → Billing → Upgrade to Pro**. You get:

- image storage: 1 GB → 100 GB
- no more pausing (the cron can stay)
- daily automatic database backups

## How it works

| Part                        | Where                                                                     |
| --------------------------- | ------------------------------------------------------------------------- |
| Public site                 | `src/app/(public)/[lang]/…`, cached                                       |
| Sign-in                     | `src/components/edit/LoginDialog.tsx`                                     |
| Edit mode                   | `src/components/edit` (loaded only for signed-in admins)                  |
| Security                    | RLS in the database: only users with `admin = true` in `users` can write  |
| Image resizing              | in the browser before upload (`src/lib/admin.ts`)                         |
| Cache refresh & translation | `POST /api/revalidate`; translation runs on **💾 Spremi**                 |
| Manual translation fixes    | edit `*_en/_it/_de` in Supabase Table Editor and set `translation_locked` |
| Posts and galleries         | one `pages` table; `parent_id` set = gallery under that post              |
| Deleting                    | permanent, rows and image files; a deleted picture can be undone for 10 s |
