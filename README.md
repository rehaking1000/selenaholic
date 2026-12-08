# Selena — Official Website

Cinematic VIP landing page for **Selena** (Kendine Bayan): entrance experience, sponsor wall, social destinations, contact sheet gallery, and ambient music.

**Live:** [selenaholic.vip](https://selenaholic.vip)

## Features

- Immersive entrance gate with particle dust, aurora glow, and sound / silent entry
- Background theme music with elegant floating on/off control
- Sponsor tiers: Exclusive · Ana · Gold · Sponsor (filters + promo carousel)
- Social cards with original destinations preserved
- Kontakt baskı film-strip gallery
- Mobile bottom navigation + desktop sticky nav
- GitHub Pages ready (static HTML/CSS/JS)

## Local preview

```bash
npm start
```

Open `http://127.0.0.1:8765` (site) and `http://127.0.0.1:8765/admin/` (admin).

Without Node, any static server still works for the public page; `/js/env.js` stays empty until Supabase secrets are configured.

## Admin (Supabase)

Lightweight Turkish admin: login, image upload, URL, active/inactive, save.

1. In Supabase SQL Editor, run `supabase/schema.sql`.
2. Create an Auth user (email/password).
3. Add them as admin: `insert into public.admins (user_id) values ('YOUR-USER-UUID');`
4. Set app secrets `SUPABASE_URL` and `SUPABASE_ANON_KEY` (anon key only — RLS enforces admin writes).

Public site design is unchanged; content overlays via `data-slot` when Supabase is configured. Without secrets, hardcoded assets remain.

## Structure

```
index.html          # public page
admin/              # admin panel
css/main.css
js/main.js          # entrance, music, carousel
js/content.js       # optional Supabase content overlay
js/env.js           # filled at build/start from SUPABASE_* (publishable only)
js/supabase-config.js # loads /api/public-config then falls back to env.js
api/public-config.js  # returns project URL + anon key from host env
server.mjs          # local/static host + env injection
supabase/schema.sql # tables, RLS, storage, seed
assets/
CNAME
```

## Notes

- Music starts only after **Sesle gir**.
- `prefers-reduced-motion` is respected.
- Public visitors have no login; only `/admin` uses Supabase Auth.
- Never put the Supabase service-role key in the frontend or in app secrets for this site.
