-- Selena: separate logo + background image fields
-- Run once in Supabase SQL Editor (preserves existing image_url data).

alter table public.site_items
  add column if not exists logo_url text,
  add column if not exists background_image_url text;

-- Map legacy image_url into the correct new column by placement type.
update public.site_items
set background_image_url = coalesce(background_image_url, image_url)
where image_url is not null
  and section in ('banner', 'top', 'ana');

update public.site_items
set logo_url = coalesce(logo_url, image_url)
where image_url is not null
  and section in ('featured', 'cells', 'gold', 'sponsor', 'community');

-- Featured open cards that only had a logo stay on logo_url (above).
-- Top/Ana art was the primary image → background (above).

grant select on table public.site_items to anon, authenticated;
grant insert, update, delete on table public.site_items to authenticated;
