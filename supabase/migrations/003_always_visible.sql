-- Pages are always visible: there is no "hidden" switch any more.
-- The column stays because the visitor rules (RLS) check it.
alter table pages alter column published set default true;
update pages set published = true where not published;
