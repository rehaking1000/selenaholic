-- Selena CMS v2 — non-destructive.
-- Prefer dedicated tables when available. Until applied, the app stores
-- draft/published JSON documents in site_items rows:
--   cms_doc_draft (is_active=false) and cms_doc_published (is_active=true).
-- Safe to re-run.

create extension if not exists "pgcrypto";

create table if not exists public.website_sections (
  id text primary key,
  key text not null,
  name text not null,
  description text,
  icon text,
  layout text not null default 'grid',
  sort_order int not null default 0,
  is_visible boolean not null default true,
  colors jsonb not null default '{}'::jsonb,
  background_image text,
  cols_desktop int not null default 3,
  cols_mobile int not null default 1,
  gap int not null default 16,
  show_section_title boolean not null default true,
  config jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.website_items (
  id text primary key,
  section_id text not null references public.website_sections (id) on delete cascade,
  name text not null,
  title text,
  description text,
  secondary text,
  badge text,
  button_text text,
  url text,
  logo_url text,
  banner_url text,
  background_url text,
  display_mode text not null default 'custom',
  is_visible boolean not null default true,
  sort_order int not null default 0,
  border_color text,
  background_color text,
  text_color text,
  overlay_opacity numeric not null default 0,
  show_logo boolean not null default false,
  show_title boolean not null default false,
  show_description boolean not null default false,
  show_badge boolean not null default false,
  show_button boolean not null default false,
  font_size text,
  image_config jsonb not null default '{}'::jsonb,
  config jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.website_revisions (
  id text primary key,
  kind text not null check (kind in ('draft', 'published')),
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id)
);

create index if not exists website_sections_sort_idx on public.website_sections (sort_order);
create index if not exists website_items_section_idx on public.website_items (section_id, sort_order);
create unique index if not exists website_revisions_kind_uidx on public.website_revisions (kind);

revoke all on table public.website_sections from public, anon, authenticated;
revoke all on table public.website_items from public, anon, authenticated;
revoke all on table public.website_revisions from public, anon, authenticated;

grant select on table public.website_sections to anon, authenticated;
grant select on table public.website_items to anon, authenticated;
grant select on table public.website_revisions to anon, authenticated;
grant insert, update, delete on table public.website_sections to authenticated;
grant insert, update, delete on table public.website_items to authenticated;
grant insert, update, delete on table public.website_revisions to authenticated;

alter table public.website_sections enable row level security;
alter table public.website_items enable row level security;
alter table public.website_revisions enable row level security;

drop policy if exists "website_sections_select" on public.website_sections;
create policy "website_sections_select"
  on public.website_sections for select
  to anon, authenticated
  using (is_visible = true or public.is_admin());

drop policy if exists "website_sections_admin_write" on public.website_sections;
create policy "website_sections_admin_write"
  on public.website_sections for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "website_items_select" on public.website_items;
create policy "website_items_select"
  on public.website_items for select
  to anon, authenticated
  using (is_visible = true or public.is_admin());

drop policy if exists "website_items_admin_write" on public.website_items;
create policy "website_items_admin_write"
  on public.website_items for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "website_revisions_select" on public.website_revisions;
create policy "website_revisions_select"
  on public.website_revisions for select
  to anon, authenticated
  using (kind = 'published' or public.is_admin());

drop policy if exists "website_revisions_admin_write" on public.website_revisions;
create policy "website_revisions_admin_write"
  on public.website_revisions for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Raise media limit so designed banners upload cleanly (was 5 MiB).
update storage.buckets
set file_size_limit = 12582912
where id = 'media';
