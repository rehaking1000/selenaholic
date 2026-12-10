-- Independent occupancy flag (do not confuse with is_active).
-- is_active  = show/hide on the public site
-- is_occupied = placement is sold/filled ("Dolu") vs available ("Yerini al")

alter table public.site_items
  add column if not exists is_occupied boolean not null default false;

comment on column public.site_items.is_occupied is
  'True when the placement is occupied/sold. Independent from is_active.';

-- Seed known occupied placements without wiping other fields.
update public.site_items set is_occupied = true
where id in ('banner_1', 'feat_1', 'top_1', 'gold_1')
  and is_occupied = false;
