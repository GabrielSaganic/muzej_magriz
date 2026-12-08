-- Muzej Magriž: initial schema.
-- Run once in Supabase → SQL Editor (or `supabase db push`).
--
-- All content is a "page": a title, rich text and a grid of images.
-- Editors write Croatian only (*_hr columns). Translations (*_en, *_it, *_de)
-- are filled automatically by /api/revalidate. If you fix a translation by hand,
-- set translation_locked = true so the automation does not overwrite it.

create extension if not exists pgcrypto;

-- ─── Users (who may edit) ───────────────────────────────────────────────────
-- Every auth user gets a row here automatically. Only users with admin = true
-- may edit content. Set the flag in Supabase → Table Editor → users.
create table if not exists users (
  id uuid primary key references auth.users on delete cascade,
  email text,
  admin boolean not null default false,
  created_at timestamptz not null default now()
);
alter table users enable row level security;
create policy "users read self" on users for select to authenticated using (id = auth.uid());
grant select on users to authenticated;

create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.users (id, email) values (new.id, new.email) on conflict do nothing;
  return new;
end; $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();
revoke execute on function handle_new_user() from public, anon, authenticated;

-- runs with the caller's rights: each user can read only their own row
create or replace function is_admin() returns boolean
language sql stable set search_path = public as $$
  select coalesce((select admin from public.users where id = auth.uid()), false);
$$;
revoke execute on function is_admin() from public;
grant execute on function is_admin() to authenticated;

-- ─── Pages ──────────────────────────────────────────────────────────────────
create table if not exists pages (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title_hr text not null default '',
  title_en text, title_it text, title_de text,
  content_hr text not null default '',   -- HTML from the editor
  content_en text, content_it text, content_de text,
  published boolean not null default false,
  position int not null default 0,
  translation_locked boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function set_updated_at() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end; $$;
create trigger pages_updated before update on pages for each row execute function set_updated_at();

-- ─── Images (the grid under a page's text) ──────────────────────────────────
create table if not exists images (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references pages on delete cascade,
  path text not null,         -- large version (~2000px) in the "images" bucket
  thumb_path text not null,   -- small version (~500px)
  width int, height int,
  description_hr text not null default '',
  description_en text, description_it text, description_de text,
  position int not null default 0,
  translation_locked boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists images_page_idx on images (page_id, position);

-- ─── Row level security ─────────────────────────────────────────────────────
alter table pages enable row level security;
alter table images enable row level security;

-- the public sees only published, non-deleted pages and their images
create policy "public pages" on pages for select to anon using (published and deleted_at is null);
create policy "public images" on images for select to anon using (
  deleted_at is null and exists (select 1 from pages p where p.id = page_id and p.published and p.deleted_at is null)
);

-- admins may do everything
create policy "admin pages" on pages for all to authenticated using (is_admin()) with check (is_admin());
create policy "admin images" on images for all to authenticated using (is_admin()) with check (is_admin());

-- table privileges (newer Supabase projects no longer grant these automatically)
grant select on pages, images to anon;
grant select, insert, update, delete on pages, images to authenticated;
-- for the import scripts (they use the service role key)
grant select, insert, update, delete on pages, images, users to service_role;

-- ─── Page overview (image count + cover) ────────────────────────────────────
create or replace view pages_overview with (security_invoker = true) as
select p.*,
  (select count(*) from images i where i.page_id = p.id and i.deleted_at is null)::int as image_count,
  (select i.thumb_path from images i where i.page_id = p.id and i.deleted_at is null
     order by i.position, i.created_at limit 1) as cover_thumb,
  (select i.path from images i where i.page_id = p.id and i.deleted_at is null
     order by i.position, i.created_at limit 1) as cover_large
from pages p;
grant select on pages_overview to anon, authenticated, service_role;

-- ─── Storage ────────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('images', 'images', true, 20971520, array['image/webp','image/jpeg','image/png'])
on conflict (id) do nothing;

create policy "admin upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'images' and is_admin());
create policy "admin update" on storage.objects for update to authenticated
  using (bucket_id = 'images' and is_admin());
create policy "admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'images' and is_admin());
