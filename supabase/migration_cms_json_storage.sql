-- Optional: allow storing cms/published.json in the media bucket as a public mirror.
-- Not required if site_items cms_doc_published works. Non-destructive.

update storage.buckets
set allowed_mime_types = array[
  'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/json'
]::text[]
where id = 'media';
