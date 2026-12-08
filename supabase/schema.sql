-- Selena admin: run once in Supabase SQL Editor (as project owner).
-- Creates content table, admin check, storage bucket, grants, and RLS.

create extension if not exists "pgcrypto";

-- Who may write
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admins where user_id = auth.uid()
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- Editable slots (banners + content blocks)
create table if not exists public.site_items (
  id text primary key,
  section text not null,
  label text not null,
  title text,
  subtitle text,
  url text,
  image_url text,
  logo_url text,
  background_image_url text,
  is_active boolean not null default true,
  is_occupied boolean not null default false,
  button_text text,
  sort_order int not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.site_items
  add column if not exists logo_url text,
  add column if not exists background_image_url text,
  add column if not exists is_occupied boolean not null default false,
  add column if not exists button_text text;

create index if not exists site_items_section_idx on public.site_items (section, sort_order);
create index if not exists site_items_active_idx on public.site_items (is_active);

-- Explicit API privileges (PostgREST)
revoke all on table public.admins from public, anon, authenticated;
revoke all on table public.site_items from public, anon, authenticated;

grant select on table public.admins to authenticated;
grant select on table public.site_items to anon, authenticated;
grant insert, update, delete on table public.site_items to authenticated;

alter table public.admins enable row level security;
alter table public.site_items enable row level security;

drop policy if exists "admins_select_self" on public.admins;
create policy "admins_select_self"
  on public.admins for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- Anonymous + non-admin: only active rows.
-- Administrators: all rows (including inactive).
drop policy if exists "site_items_public_read" on public.site_items;
drop policy if exists "site_items_select" on public.site_items;
create policy "site_items_select"
  on public.site_items for select
  to anon, authenticated
  using (is_active = true or public.is_admin());

drop policy if exists "site_items_admin_insert" on public.site_items;
create policy "site_items_admin_insert"
  on public.site_items for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "site_items_admin_update" on public.site_items;
create policy "site_items_admin_update"
  on public.site_items for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "site_items_admin_delete" on public.site_items;
create policy "site_items_admin_delete"
  on public.site_items for delete
  to authenticated
  using (public.is_admin());

-- Storage bucket: public read, admin write, images only, max 5 MiB
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'media',
  'media',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']::text[]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "media_public_read" on storage.objects;
create policy "media_public_read"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'media');

drop policy if exists "media_admin_insert" on storage.objects;
create policy "media_admin_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'media'
    and public.is_admin()
    and (
      lower(coalesce(metadata->>'mimetype', '')) in (
        'image/jpeg', 'image/png', 'image/webp', 'image/gif'
      )
      or lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp', 'gif')
    )
    and (
      (metadata->>'size') is null
      or (
        (metadata->>'size') ~ '^[0-9]+$'
        and (metadata->>'size')::bigint <= 5242880
      )
    )
  );

drop policy if exists "media_admin_update" on storage.objects;
create policy "media_admin_update"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'media' and public.is_admin())
  with check (
    bucket_id = 'media'
    and public.is_admin()
    and (
      lower(coalesce(metadata->>'mimetype', '')) in (
        'image/jpeg', 'image/png', 'image/webp', 'image/gif'
      )
      or lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp', 'gif')
    )
    and (
      (metadata->>'size') is null
      or (metadata->>'size') ~ '^[0-9]+$'
         and (metadata->>'size')::bigint <= 5242880
    )
  );

drop policy if exists "media_admin_delete" on storage.objects;
create policy "media_admin_delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'media' and public.is_admin());

-- Seed editable slots (safe to re-run)
insert into public.site_items (id, section, label, title, subtitle, url, image_url, is_active, sort_order) values
  ('banner_1', 'banner', 'Banner 1', 'Stake · Selena', null, 'https://t.me/selenasocial', 'assets/banner-stake.webp', true, 10),
  ('banner_2', 'banner', 'Banner 2', 'Banner alanı', 'Yerini al ↗', 'https://t.me/selenasocial', 'assets/banner-slot-1.webp', true, 20),
  ('banner_3', 'banner', 'Banner 3', 'Banner alanı', 'Yerini al ↗', 'https://t.me/selenasocial', 'assets/banner-slot-2.webp', true, 30),
  ('community_1', 'community', 'Topluluk şeridi', 'SELENA TOPLULUĞU · TELEGRAM''DA BULUŞUYORUZ', 'Katıl ↗', 'https://t.me/selenasocial', null, true, 40),
  ('feat_1', 'featured', 'Özel iş birliği 1 (logo)', 'Stake · Exclusive partner', 'Sezonun tek exclusive markası.', 'https://t.me/selenasocial', 'assets/logo-stake.webp', true, 50),
  ('feat_2', 'featured', 'Özel iş birliği 2', 'Özel vitrin alanı', 'Tam genişlikte öne çıkan iş birliği satırı.', 'https://t.me/selenasocial', null, true, 60),
  ('cell_1', 'cells', 'Topluluk hücre 1', 'İstanbul', 'Şehir rotası', 'https://t.me/selenasocial', 'assets/logo-ph-01.webp', true, 70),
  ('cell_2', 'cells', 'Topluluk hücre 2', 'Sezon 1', 'Bölüm akışı', 'https://t.me/selenasocial', 'assets/logo-ph-02.webp', true, 80),
  ('cell_3', 'cells', 'Topluluk hücre 3', 'Sponsor', 'Marka alanı', 'https://t.me/selenasocial', 'assets/logo-ph-03.webp', true, 90),
  ('cell_4', 'cells', 'Topluluk hücre 4', 'Sosyal', 'İçerik ağı', 'https://t.me/selenasocial', 'assets/logo-ph-04.webp', true, 100),
  ('feat_3', 'featured', 'Özel iş birliği 3', 'Topluluk duyuru şeridi', 'Kampanya ve iş birliği duyuruları.', 'https://t.me/selenasocial', null, true, 110),
  ('top_1', 'top', 'Top sponsor 1', 'Exclusive vitrin', 'Sezonun yüzü · Stake', 'https://t.me/selenasocial', 'assets/exclusive-stake.webp', true, 120),
  ('top_2', 'top', 'Top sponsor 2', 'Top sponsor alanı', 'Geniş yatay kart · markanı öne çıkar', 'https://t.me/selenasocial', 'assets/logo-ph-05.webp', true, 130),
  ('ana_1', 'ana', 'Ana sponsor 1', 'Sezonun yüzü', 'Ana sponsor · vitrin', 'https://t.me/selenasocial', 'assets/ana-01.webp', true, 140),
  ('ana_2', 'ana', 'Ana sponsor 2', 'Kırmızı halı', 'Ana sponsor · gece', 'https://t.me/selenasocial', 'assets/ana-02.webp', true, 150),
  ('ana_3', 'ana', 'Ana sponsor 3', 'Gece vitrini', 'Ana sponsor · sahne', 'https://t.me/selenasocial', 'assets/ana-03.webp', true, 160),
  ('community_2', 'community', 'İkinci duyuru şeridi', '@KENDINEBAYAN · SELENA HER YERDE', 'Takip et ↗', 'https://instagram.com/kendinebayan', null, true, 170),
  ('gold_1', 'gold', 'Gold 1', 'Gold alan 1', 'Marka · topluluk vitrini', 'https://t.me/selenasocial', 'assets/logo-ph-01.webp', true, 180),
  ('gold_2', 'gold', 'Gold 2', 'Gold alan 2', 'Marka · topluluk vitrini', 'https://t.me/selenasocial', 'assets/logo-ph-02.webp', true, 190),
  ('gold_3', 'gold', 'Gold 3', 'Gold alan 3', 'Marka · topluluk vitrini', 'https://t.me/selenasocial', 'assets/logo-ph-03.webp', true, 200),
  ('gold_4', 'gold', 'Gold 4', 'Gold alan 4', 'Marka · topluluk vitrini', 'https://t.me/selenasocial', 'assets/logo-ph-04.webp', true, 210),
  ('gold_5', 'gold', 'Gold 5', 'Gold alan 5', 'Marka · topluluk vitrini', 'https://t.me/selenasocial', 'assets/logo-ph-05.webp', true, 220),
  ('gold_6', 'gold', 'Gold 6', 'Gold alan 6', 'Marka · topluluk vitrini', 'https://t.me/selenasocial', 'assets/logo-ph-06.webp', true, 230),
  ('sponsor_1', 'sponsor', 'Sponsor 01', 'Sponsor 01', 'Reklam / marka alanı', 'https://t.me/selenasocial', 'assets/logo-ph-01.webp', true, 240),
  ('sponsor_2', 'sponsor', 'Sponsor 02', 'Sponsor 02', 'Reklam / marka alanı', 'https://t.me/selenasocial', 'assets/logo-ph-02.webp', true, 250),
  ('sponsor_3', 'sponsor', 'Sponsor 03', 'Sponsor 03', 'Reklam / marka alanı', 'https://t.me/selenasocial', 'assets/logo-ph-03.webp', true, 260),
  ('sponsor_4', 'sponsor', 'Sponsor 04', 'Sponsor 04', 'Reklam / marka alanı', 'https://t.me/selenasocial', 'assets/logo-ph-04.webp', true, 270),
  ('sponsor_5', 'sponsor', 'Sponsor 05', 'Sponsor 05', 'Reklam / marka alanı', 'https://t.me/selenasocial', 'assets/logo-ph-05.webp', true, 280),
  ('sponsor_6', 'sponsor', 'Sponsor 06', 'Sponsor 06', 'Reklam / marka alanı', 'https://t.me/selenasocial', 'assets/logo-ph-06.webp', true, 290),
  ('sponsor_7', 'sponsor', 'Sponsor 07', 'Sponsor 07', 'Reklam / marka alanı', 'https://t.me/selenasocial', 'assets/logo-ph-07.webp', true, 300),
  ('sponsor_8', 'sponsor', 'Sponsor 08', 'Sponsor 08', 'Reklam / marka alanı', 'https://t.me/selenasocial', 'assets/logo-ph-08.webp', true, 310),
  ('sponsor_9', 'sponsor', 'Sponsor 09', 'Sponsor 09', 'Reklam / marka alanı', 'https://t.me/selenasocial', 'assets/logo-ph-09.webp', true, 320),
  ('sponsor_10', 'sponsor', 'Sponsor 10', 'Sponsor 10', 'Reklam / marka alanı', 'https://t.me/selenasocial', 'assets/logo-ph-10.webp', true, 330)
on conflict (id) do nothing;

-- After creating your Auth user in Supabase Dashboard, add them as admin:
-- insert into public.admins (user_id) values ('YOUR-USER-UUID');
