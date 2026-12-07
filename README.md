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

Any static server works:

```bash
python3 -m http.server 8765 --bind 127.0.0.1
```

Open `http://127.0.0.1:8765`.

## Structure

```
index.html      # page markup
css/main.css    # visual system + animations
js/main.js      # gate, music, carousel, gallery, interactions
assets/         # images, sea video, theme audio
CNAME           # selenaholic.vip
```

## Notes

- Music starts only after the visitor chooses **Sesle gir** (browser autoplay policy).
- Prefer `prefers-reduced-motion` is respected for particles, zooms, and reveals.
- No login, registration, or membership system.
