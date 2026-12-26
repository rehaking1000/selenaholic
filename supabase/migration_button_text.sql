-- Independent bottom button label (occupied-state "Dolu" text).
-- Empty string hides the button. NULL means use the default "Dolu".
-- Independent from is_occupied / is_active and from slot counters.

alter table public.site_items
  add column if not exists button_text text;

comment on column public.site_items.button_text is
  'Custom label for the occupied-state bottom button. Empty string hides the button. NULL uses default Dolu.';
