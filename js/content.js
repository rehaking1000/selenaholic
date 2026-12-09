(async () => {
  const cfg =
    typeof window.selenaLoadSupabaseConfig === "function"
      ? await window.selenaLoadSupabaseConfig()
      : window.__SELENA_ENV__ || {};

  const url = String(cfg.supabaseUrl || "").trim();
  const key = String(cfg.supabaseAnonKey || "").trim();
  if (!url || !key || !window.supabase) return;

  const sb = window.supabase.createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const COUNT_SECTIONS = ["top", "ana", "gold", "sponsor", "featured", "banner"];

  const safeHttpUrl = (value) => {
    const raw = String(value ?? "").trim();
    if (!raw) return "";
    try {
      const u = new URL(raw, window.location.href);
      if (u.protocol !== "http:" && u.protocol !== "https:") return "";
      return u.href;
    } catch {
      return "";
    }
  };

  const withCacheBust = (src, updatedAt) => {
    const raw = String(src || "").trim();
    if (!raw) return "";
    let safe = safeHttpUrl(raw) || raw;
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(safe) && !/^https?:\/\//i.test(safe)) return "";

    const token = updatedAt
      ? String(Date.parse(updatedAt) || updatedAt)
      : String(Date.now());

    if (!/^https?:\/\//i.test(safe) && !safe.startsWith("/") && !safe.startsWith("assets/")) {
      return safe;
    }

    try {
      const base = /^https?:\/\//i.test(safe) ? undefined : window.location.href;
      const u = new URL(safe, base);
      u.searchParams.delete("v");
      u.searchParams.set("v", token);
      return /^https?:\/\//i.test(safe) ? u.href : `${u.pathname}?${u.searchParams.toString()}`;
    } catch {
      const clean = safe.split("?")[0];
      return `${clean}?v=${encodeURIComponent(token)}`;
    }
  };

  const collect = (el, sel) => {
    const out = [];
    if (el.matches?.(sel)) out.push(el);
    el.querySelectorAll(sel).forEach((n) => out.push(n));
    return out;
  };

  const setVisible = (node, on) => {
    if (!node) return;
    if (on) {
      node.hidden = false;
      node.removeAttribute("hidden");
    } else {
      node.hidden = true;
      node.setAttribute("hidden", "");
    }
  };

  /**
   * Intentionally empty (null or "") clears hardcoded HTML and hides the node.
   * Never restore defaults with `value || hardcoded`.
   */
  const applyTextField = (el, sel, value) => {
    const raw = value == null ? "" : String(value);
    const has = raw.length > 0;
    collect(el, sel).forEach((n) => {
      n.textContent = has ? raw : "";
      setVisible(n, has);
    });
  };

  const setImgSrc = (img, src) => {
    img.removeAttribute("srcset");
    img.removeAttribute("sizes");
    if (img.getAttribute("src") !== src) {
      img.setAttribute("src", src);
    } else {
      img.removeAttribute("src");
      img.setAttribute("src", src);
    }
  };

  const parsePacked = (raw) => {
    const s = String(raw || "").trim();
    if (!s.startsWith("{")) return null;
    try {
      const j = JSON.parse(s);
      if (j && (j.v === 2 || "logo" in j || "bg" in j || "occupied" in j || "btn" in j)) return j;
    } catch (_) {}
    return null;
  };

  const legacySplit = (item) => {
    let logo = item.logo_url || null;
    let bg = item.background_image_url || null;
    const packed = parsePacked(item.image_url);
    if (packed) {
      if (!logo) logo = packed.logo || null;
      if (!bg) bg = packed.bg || null;
    } else {
      const raw = String(item.image_url || "").trim();
      if (!logo && !bg && raw) {
        const sec = item.section;
        if (sec === "banner" || sec === "top" || sec === "ana") bg = raw;
        else logo = raw;
      }
    }
    return { logo, bg, packed };
  };

  const resolveOccupied = (item, el, packed) => {
    if (typeof item.is_occupied === "boolean") return item.is_occupied;
    if (packed && typeof packed.occupied === "boolean") return packed.occupied;
    if (el?.hasAttribute("data-default-occupied")) {
      return el.getAttribute("data-default-occupied") === "true";
    }
    return false;
  };

  /** null = use state default; "" = hide; string = custom label */
  const resolveButtonText = (item, packed) => {
    if (typeof item.button_text === "string") return item.button_text;
    if (packed && typeof packed.btn === "string") return packed.btn;
    return null;
  };

  const applyLink = (el, link) => {
    const targets = [];
    if (el.tagName === "A") targets.push(el);
    el.querySelectorAll("[data-slot-url]").forEach((a) => targets.push(a));

    targets.forEach((a) => {
      if (link) {
        a.href = link;
        a.removeAttribute("aria-disabled");
        a.style.removeProperty("pointer-events");
        a.style.removeProperty("cursor");
      } else {
        // Intentionally removed URL — not clickable, no leftover navigation.
        a.removeAttribute("href");
        a.setAttribute("aria-disabled", "true");
        a.style.pointerEvents = "none";
        a.style.cursor = "default";
      }
    });
  };

  const applyOccupancyAndButton = (el, occupied, buttonText) => {
    el.classList.toggle("is-occupied", occupied);
    el.classList.toggle("is-available", !occupied);
    el.classList.toggle("feat--sold", occupied && el.classList.contains("feat"));
    el.classList.toggle("feat--open", !occupied && el.classList.contains("feat"));
    el.classList.toggle("hcard--filled", occupied && el.classList.contains("hcard"));
    el.classList.toggle("ph", !occupied && el.classList.contains("sl"));

    const explicit = typeof buttonText === "string";
    const hideBtn = explicit && buttonText.trim() === "";
    const label = hideBtn
      ? ""
      : explicit
        ? buttonText
        : occupied
          ? "Dolu"
          : "Yerini al ↗";

    // Available CTA ("Yerini al" / custom)
    collect(el, "[data-slot-cta]").forEach((n) => {
      if (occupied || hideBtn) {
        setVisible(n, false);
        return;
      }
      // Banner overlay CTA may wrap title+sub — only set text on leaf CTAs without title slots
      if (!n.querySelector("[data-slot-title],[data-slot-sub]")) {
        n.textContent = label;
      }
      setVisible(n, true);
    });

    // Occupied filled button
    collect(el, "[data-slot-cta-filled]").forEach((n) => {
      if (!occupied || hideBtn) {
        setVisible(n, false);
        n.textContent = "";
        return;
      }
      n.textContent = label;
      setVisible(n, true);
    });
  };

  const applyImageRole = (el, role, imageUrl, updatedAt) => {
    const imgs = collect(el, `[data-slot-${role}]`);
    const placeholders = collect(el, `[data-slot-${role}-ph]`);
    const media = role === "logo" ? collect(el, "[data-slot-media]") : [];
    const className = role === "logo" ? "has-slot-logo" : "has-slot-bg";

    if (imageUrl) {
      const src = withCacheBust(imageUrl, updatedAt);
      if (!src || !imgs.length) return;
      el.classList.add(className);
      media.forEach((m) => setVisible(m, true));
      placeholders.forEach((ph) => setVisible(ph, false));
      imgs.forEach((img) => {
        setVisible(img, true);
        setImgSrc(img, src);
      });
      return;
    }

    el.classList.remove(className);
    media.forEach((m) => setVisible(m, false));
    placeholders.forEach((ph) => setVisible(ph, true));
    imgs.forEach((img) => {
      // No silent restore of hardcoded src for cleared logos/backgrounds.
      // Only use data-default-src when the DB field was never managed (null logo AND
      // element still has an initial hardcoded marketing asset). Cleared = hide.
      img.removeAttribute("src");
      setVisible(img, false);
    });
  };

  /**
   * Community join CTA is historically stored in `subtitle` (data-slot-sub).
   * `button_text` overrides: "" = hide button; non-empty = custom label; null = use subtitle.
   */
  const applyCommunityCta = (el, subtitle, buttonText) => {
    const ctas = collect(el, ".comm-bar__cta");
    if (!ctas.length) return { hasButton: false };

    const explicit = typeof buttonText === "string";
    const hideBtn = explicit && buttonText.trim() === "";
    const label = hideBtn
      ? ""
      : explicit
        ? buttonText
        : subtitle == null
          ? ""
          : String(subtitle);

    const show = label.length > 0;
    ctas.forEach((n) => {
      n.textContent = show ? label : "";
      setVisible(n, show);
    });
    return { hasButton: show };
  };

  const applyCommunityChrome = (el, { title, subtitle, logo, bg, link, buttonText }) => {
    if (!el.classList.contains("comm-bar")) return;
    const hasTitle = Boolean(title && String(title).length);
    const { hasButton } = applyCommunityCta(el, subtitle, buttonText);
    const hasLogo = Boolean(logo);
    const hasBg = Boolean(bg);
    const bannerOnly = hasBg && !hasTitle && !hasButton && !hasLogo;

    el.classList.toggle("comm-bar--banner-only", bannerOnly);
    el.classList.toggle("comm-bar--textless", !hasTitle && !hasButton);

    collect(el, ".comm-bar__pulse").forEach((n) => {
      setVisible(n, !hasLogo && !bannerOnly);
    });

    // Clickable only with URL (banner-only may still link without a visible button).
    applyLink(el, link);
  };

  const occupancyById = new Map();

  const applyItem = (item) => {
    const nodes = document.querySelectorAll(`[data-slot="${CSS.escape(item.id)}"]`);
    if (!nodes.length) return;
    const { logo, bg, packed } = legacySplit(item);

    nodes.forEach((el) => {
      if (!item.is_active) {
        el.hidden = true;
        el.setAttribute("aria-hidden", "true");
        occupancyById.set(item.id, {
          section: item.section,
          active: false,
          occupied: resolveOccupied(item, el, packed),
        });
        return;
      }
      el.hidden = false;
      el.removeAttribute("aria-hidden");

      const occupied = resolveOccupied(item, el, packed);
      const buttonText = resolveButtonText(item, packed);
      occupancyById.set(item.id, { section: item.section, active: true, occupied });

      const link = safeHttpUrl(item.url);
      applyLink(el, link);

      applyImageRole(el, "logo", logo, item.updated_at);
      applyImageRole(el, "bg", bg, item.updated_at);

      // Always apply text fields — empty/null clears hardcoded markup.
      // Never use `value || default` — intentional empty must remove site text.
      applyTextField(el, "[data-slot-title]", item.title);

      if (el.classList.contains("comm-bar")) {
        // Community: subtitle/button handled in applyCommunityChrome (join CTA).
        applyCommunityChrome(el, {
          title: item.title,
          subtitle: item.subtitle,
          logo,
          bg,
          link,
          buttonText,
        });
      } else {
        applyTextField(el, "[data-slot-sub]", item.subtitle);
        applyOccupancyAndButton(el, occupied, buttonText);

        // If both title and subtitle cleared on a banner overlay CTA, hide the whole overlay.
        collect(el, "[data-slot-cta]").forEach((cta) => {
          if (!cta.querySelector("[data-slot-title],[data-slot-sub]")) return;
          const titleOn = [...cta.querySelectorAll("[data-slot-title]")].some(
            (n) => !n.hidden && n.textContent
          );
          const subOn = [...cta.querySelectorAll("[data-slot-sub]")].some(
            (n) => !n.hidden && n.textContent
          );
          if (!occupied && !titleOn && !subOn) setVisible(cta, false);
        });
      }
    });
  };

  const updateCounters = () => {
    const bySection = {};
    occupancyById.forEach((info) => {
      if (!COUNT_SECTIONS.includes(info.section)) return;
      bySection[info.section] = bySection[info.section] || { total: 0, available: 0 };
      if (!info.active) return;
      bySection[info.section].total += 1;
      if (!info.occupied) bySection[info.section].available += 1;
    });

    Object.entries(bySection).forEach(([sec, stats]) => {
      document.querySelectorAll(`[data-cat-count="${sec}"]`).forEach((el) => {
        el.textContent = `${stats.available} / ${stats.total} müsait`;
      });
    });
  };

  try {
    let query = await sb
      .from("site_items")
      .select(
        "id,section,title,subtitle,url,image_url,logo_url,background_image_url,is_active,is_occupied,button_text,updated_at"
      );
    if (query.error) {
      query = await sb
        .from("site_items")
        .select(
          "id,section,title,subtitle,url,image_url,logo_url,background_image_url,is_active,updated_at"
        );
    }
    if (query.error) {
      query = await sb
        .from("site_items")
        .select("id,section,title,subtitle,url,image_url,is_active,updated_at");
    }
    if (query.error || !query.data) return;

    document.querySelectorAll("[data-slot]").forEach((el) => {
      el.hidden = true;
      el.setAttribute("aria-hidden", "true");
    });
    query.data.forEach(applyItem);
    updateCounters();
  } catch (_) {
    /* keep hardcoded markup if overlay fails */
  }
})();
