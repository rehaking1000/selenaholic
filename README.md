# Selena — Official Website

Sponsor-first page for **Selena** (Kendine Bayan): the homepage opens on the sponsor wall, then social destinations, gallery, and contact. The black and gold brand is unchanged.

**Live:** [selenaholic.vip](https://selenaholic.vip)

## Features

- Immersive entrance gate with particle dust, aurora glow, and sound / silent entry
- **Dynamic CMS sponsor wall** — unlimited sections and sponsors, managed in `/admin`
- Image-only and custom content display modes (no forced overlays)
- Centralized image upload (PNG/JPG/WEBP/GIF, contain-by-default, no silent crop)
- Draft → Publish workflow with desktop/tablet/mobile preview
- Social cards, kontakt gallery, mobile nav
- GitHub Pages / static hosting ready

## Local preview

```bash
npm start
```

Open `http://127.0.0.1:8765` (site) and `http://127.0.0.1:8765/admin/` (admin).

```bash
npm run build   # writes public/ for hosting
node scripts/test-cms.mjs   # requires Playwright + a running server
```

## Admin CMS (Supabase)

Turkish panel at `/admin` → **Website & Section Management**:

- **+ CREATE SECTION** — layout, colors, columns, visibility, reorder, duplicate, delete
- **+ ADD SPONSOR** — per section, unlimited entries; move between sections; drag reorder
- IMAGE ONLY / CUSTOM CONTENT modes
- Advanced image fit (auto/contain/cover), position, scale, padding, radius
- **Kaydet** publishes immediately so the homepage updates; discard / restore remain
- Live preview (Desktop / Tablet / Mobile)

### Data

Published + draft configurations are stored as `site_items` rows:

- `cms_doc_published` (`is_active=true`) — public site reads this
- `cms_doc_draft` (`is_active=false`) — admin only

Until the first publish, the public site uses the seeded document in `js/cms-seed.js` (imported from existing content).

Optional normalized tables: run `supabase/migration_cms_v2.sql` in the Supabase SQL Editor (non-destructive). Also raises the `media` bucket limit to 12 MB.

1. Ensure `supabase/schema.sql` (and optional migrations) are applied.
2. Sign in with an administrator Auth user listed in `admins`.
3. Publishable config lives in `js/env.js` (URL + anon key only — never the service-role key).

## Structure

```
index.html              # public page (#cms-wall mount)
admin/                  # CMS panel
css/main.css            # brand styles + .cms-* layout system
js/main.js              # gate, music, gallery
js/cms-seed.js          # default document seed
js/cms-model.js         # document model / CRUD helpers
js/cms-image.js         # upload prepare (no forced crop)
js/cms-render.js        # public + preview renderer
js/env.js               # publishable Supabase URL + anon key
supabase/schema.sql
supabase/migration_cms_v2.sql
server.mjs
assets/
```

## Notes

- Music starts only after **Sesle gir**.
- `prefers-reduced-motion` is respected.
- Public visitors have no login; only `/admin` uses Supabase Auth + RLS.
- Never put the Supabase service-role key in the frontend.
- `/supabase/*` is not served by `server.mjs`.
