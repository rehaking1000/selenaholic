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
    const raw = String(value || "").trim();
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
      if (j && (j.v === 2 || "logo" in j || "bg" in j || "occupied" in j)) return j;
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

  /** Occupancy is independent from is_active. */
  const resolveOccupied = (item, el, packed) => {
    if (typeof item.is_occupied === "boolean") return item.is_occupied;
    if (packed && typeof packed.occupied === "boolean") return packed.occupied;
    if (el?.hasAttribute("data-default-occupied")) {
      return el.getAttribute("data-default-occupied") === "true";
    }
    return false;
  };

  const resolveButtonText = (item, packed) => {
    if (typeof item.button_text === "string") return item.button_text;
    if (packed && typeof packed.btn === "string") return packed.btn;
    return null; // null = default "Dolu" when occupied
  };

  const applyOccupancy = (el, occupied, buttonText) => {
    el.classList.toggle("is-occupied", occupied);
    el.classList.toggle("is-available", !occupied);
    el.classList.toggle("feat--sold", occupied && el.classList.contains("feat"));
    el.classList.toggle("feat--open", !occupied && el.classList.contains("feat"));
    el.classList.toggle("hcard--filled", occupied && el.classList.contains("hcard"));
    el.classList.toggle("ph", !occupied && el.classList.contains("sl"));

    // Available: always show Yerini al (occupancy-driven). Button text does not affect this.
    collect(el, "[data-slot-cta]").forEach((n) => {
      n.hidden = occupied;
      if (occupied) n.setAttribute("hidden", "");
      else n.removeAttribute("hidden");
    });

    // Occupied: custom button text. null → "Dolu"; "" → hide; otherwise custom label.
    collect(el, "[data-slot-cta-filled]").forEach((n) => {
      if (!occupied) {
        n.hidden = true;
        n.setAttribute("hidden", "");
        return;
      }
      const explicit = typeof buttonText === "string";
      const label = explicit ? buttonText : "Dolu";
      if (explicit && label.trim() === "") {
        n.hidden = true;
        n.setAttribute("hidden", "");
        n.textContent = "";
        return;
      }
      n.hidden = false;
      n.removeAttribute("hidden");
      n.textContent = label;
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
      media.forEach((m) => {
        m.hidden = false;
      });
      placeholders.forEach((ph) => {
        ph.hidden = true;
      });
      imgs.forEach((img) => {
        img.hidden = false;
        img.removeAttribute("hidden");
        setImgSrc(img, src);
      });
      return;
    }

    el.classList.remove(className);
    media.forEach((m) => {
      m.hidden = true;
    });
    placeholders.forEach((ph) => {
      ph.hidden = false;
      ph.removeAttribute("hidden");
    });
    imgs.forEach((img) => {
      const fallback = img.getAttribute("data-default-src");
      if (fallback) {
        img.hidden = false;
        img.removeAttribute("hidden");
        setImgSrc(img, withCacheBust(fallback, updatedAt) || fallback);
        return;
      }
      img.removeAttribute("src");
      img.hidden = true;
    });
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
      // Counters use occupancy only — button text never affects availability counts.
      applyOccupancy(el, occupied, buttonText);

      const link = safeHttpUrl(item.url);
      if (link) {
        if (el.tagName === "A") el.href = link;
        el.querySelectorAll("[data-slot-url]").forEach((a) => {
          a.href = link;
        });
      }

      applyImageRole(el, "logo", logo, item.updated_at);
      applyImageRole(el, "bg", bg, item.updated_at);

      if (item.title != null && String(item.title).length) {
        el.querySelectorAll("[data-slot-title]").forEach((n) => {
          n.textContent = item.title;
        });
      }
      if (item.subtitle != null && String(item.subtitle).length) {
        el.querySelectorAll("[data-slot-sub]").forEach((n) => {
          // Don't overwrite CTA subtitle text on available banners with empty brand copy
          // when the node is inside a CTA — subtitle updates still apply for brand text.
          n.textContent = item.subtitle;
        });
      }
    });
  };

  const updateCounters = () => {
    const bySection = {};
    occupancyById.forEach((info) => {
      if (!COUNT_SECTIONS.includes(info.section)) return;
      bySection[info.section] = bySection[info.section] || { total: 0, available: 0 };
      // Counters reflect active placements only (hidden inactive cards don't count).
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
          "id,section,title,subtitle,url,image_url,logo_url,background_image_url,is_active,is_occupied,updated_at"
        );
    }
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
