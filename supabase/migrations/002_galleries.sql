-- Galleries: a page with a parent is a gallery (title + images only), shown under its parent post.
-- Pages without a parent are the posts on the home page.

alter table pages add column if not exists parent_id uuid references pages on delete cascade;
create index if not exists pages_parent_idx on pages (parent_id, position);

-- p.* is expanded when a view is created, so the view must be rebuilt to include parent_id
drop view if exists pages_overview;
create view pages_overview with (security_invoker = true) as
select p.*,
  (select count(*) from images i where i.page_id = p.id and i.deleted_at is null)::int as image_count,
  (select i.thumb_path from images i where i.page_id = p.id and i.deleted_at is null
     order by i.position, i.created_at limit 1) as cover_thumb,
  (select i.path from images i where i.page_id = p.id and i.deleted_at is null
     order by i.position, i.created_at limit 1) as cover_large
from pages p;
grant select on pages_overview to anon, authenticated, service_role;
