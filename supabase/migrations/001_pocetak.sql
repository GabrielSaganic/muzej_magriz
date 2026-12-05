-- Muzej Magriž: početna shema
-- Pokreni jednom u Supabase → SQL Editor (ili `supabase db push`).
--
-- Tekst se piše samo na hrvatskom (*_hr stupci). Prijevodi (*_en, *_it, *_de)
-- se popunjavaju automatski preko /api/osvjezi. Ako ručno ispraviš prijevod,
-- postavi prijevod_zakljucan = true da ga automatika ne pregazi.

create extension if not exists pgcrypto;

-- ─── Urednici (tko smije uređivati) ────────────────────────────────────────
create table if not exists urednici (
  user_id uuid primary key references auth.users on delete cascade,
  ime text,
  created_at timestamptz not null default now()
);
alter table urednici enable row level security;

create or replace function je_urednik() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from urednici where user_id = auth.uid());
$$;

create policy "urednik vidi sebe" on urednici for select using (user_id = auth.uid());

-- ─── Galerije ──────────────────────────────────────────────────────────────
create table if not exists galerije (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  naziv_hr text not null default '',
  naziv_en text, naziv_it text, naziv_de text,
  opis_hr text not null default '',
  opis_en text, opis_it text, opis_de text,
  redoslijed int not null default 0,
  prijevod_zakljucan boolean not null default false,
  izbrisano_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ─── Slike ─────────────────────────────────────────────────────────────────
create table if not exists slike (
  id uuid primary key default gen_random_uuid(),
  galerija_id uuid not null references galerije on delete cascade,
  putanja text not null,          -- velika verzija (~2000px) u bucketu "slike"
  putanja_mala text not null,     -- mala verzija (~500px)
  sirina int, visina int,
  opis_hr text not null default '',
  opis_en text, opis_it text, opis_de text,
  redoslijed int not null default 0,
  prijevod_zakljucan boolean not null default false,
  izbrisano_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists slike_galerija_idx on slike (galerija_id, redoslijed);

-- ─── Članci ────────────────────────────────────────────────────────────────
create table if not exists clanci (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  naslov_hr text not null default '',
  naslov_en text, naslov_it text, naslov_de text,
  sadrzaj_hr text not null default '',   -- HTML iz uređivača
  sadrzaj_en text, sadrzaj_it text, sadrzaj_de text,
  objavljeno boolean not null default false,
  redoslijed int not null default 0,
  prijevod_zakljucan boolean not null default false,
  izbrisano_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- updated_at automatski
create or replace function postavi_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;
create trigger galerije_updated before update on galerije for each row execute function postavi_updated_at();
create trigger clanci_updated before update on clanci for each row execute function postavi_updated_at();

-- ─── Sigurnost (RLS) ───────────────────────────────────────────────────────
alter table galerije enable row level security;
alter table slike enable row level security;
alter table clanci enable row level security;

-- javnost vidi samo neizbrisano (i objavljeno za članke)
create policy "javno galerije" on galerije for select using (izbrisano_at is null or je_urednik());
create policy "javno slike" on slike for select using (izbrisano_at is null or je_urednik());
create policy "javno clanci" on clanci for select using ((objavljeno and izbrisano_at is null) or je_urednik());

-- urednik smije sve
create policy "urednik galerije" on galerije for all using (je_urednik()) with check (je_urednik());
create policy "urednik slike" on slike for all using (je_urednik()) with check (je_urednik());
create policy "urednik clanci" on clanci for all using (je_urednik()) with check (je_urednik());

-- ─── Spremište slika ───────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('slike', 'slike', true, 20971520, array['image/webp','image/jpeg','image/png'])
on conflict (id) do nothing;

create policy "urednik upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'slike' and je_urednik());
create policy "urednik update" on storage.objects for update to authenticated
  using (bucket_id = 'slike' and je_urednik());
create policy "urednik delete" on storage.objects for delete to authenticated
  using (bucket_id = 'slike' and je_urednik());

-- ─── Pregled galerija (broj slika + naslovna) ──────────────────────────────
create or replace view galerije_pregled with (security_invoker = true) as
select g.*,
  (select count(*) from slike s where s.galerija_id = g.id and s.izbrisano_at is null)::int as broj,
  (select s.putanja_mala from slike s where s.galerija_id = g.id and s.izbrisano_at is null
     order by s.redoslijed, s.created_at limit 1) as naslovna_mala,
  (select s.putanja from slike s where s.galerija_id = g.id and s.izbrisano_at is null
     order by s.redoslijed, s.created_at limit 1) as naslovna_velika
from galerije g;
