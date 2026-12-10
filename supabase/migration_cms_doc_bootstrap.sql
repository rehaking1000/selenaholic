-- Non-destructive: ensure CMS JSON document rows exist.
-- Current app stores the full draft/published website in site_items.image_url
-- as JSON (cms_doc_draft / cms_doc_published). migration_cms_v2.sql (website_* tables)
-- is OPTIONAL and not required for the active admin panel.
-- Safe to re-run. Does not delete or alter existing sponsor rows.

insert into public.site_items (
  id, section, label, title, subtitle, url, image_url,
  logo_url, background_image_url, is_active, sort_order, updated_at
) values (
  'cms_doc_published', 'cms', 'CMS Published', null, null, null,
  '{"v":2,"sections":[]}',
  null, null, true, -1, now()
), (
  'cms_doc_draft', 'cms', 'CMS Draft', null, null, null,
  '{"v":2,"sections":[]}',
  null, null, false, -2, now()
)
on conflict (id) do nothing;
