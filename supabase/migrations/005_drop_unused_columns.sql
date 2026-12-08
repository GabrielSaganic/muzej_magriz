-- Deleting is permanent (004) and every page is always visible (003),
-- so pages.deleted_at, images.deleted_at and pages.published are no longer used.
-- Run this only once the site's code no longer reads them.

-- the visitor rules and the overview view depend on the columns: replace them first
drop policy if exists "public pages" on pages;
drop policy if exists "public images" on images;
drop view if exists pages_overview;

alter table pages drop column if exists deleted_at;
alter table pages drop column if exists published;
alter table images drop column if exists deleted_at;

-- visitors may read all pages and pictures (editors write through the admin rules)
create policy "public pages" on pages for select to anon using (true);
create policy "public images" on images for select to anon using (true);

create view pages_overview with (security_invoker = true) as
select p.*,
  (select count(*) from images i where i.page_id = p.id)::int as image_count,
  (select i.thumb_path from images i where i.page_id = p.id
     order by i.position, i.created_at limit 1) as cover_thumb,
  (select i.path from images i where i.page_id = p.id
     order by i.position, i.created_at limit 1) as cover_large
from pages p;
grant select on pages_overview to anon, authenticated, service_role;
