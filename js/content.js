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
    // Prefer absolute http(s); allow site-relative asset paths.
    let safe = safeHttpUrl(raw) || raw;
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(safe) && !/^https?:\/\//i.test(safe)) return "";

    const token = updatedAt
      ? String(Date.parse(updatedAt) || updatedAt)
      : String(Date.now());

    if (!/^https?:\/\//i.test(safe) && !safe.startsWith("/") && !safe.startsWith("assets/")) {
      return safe;
    }

    // Strip prior bust params then set a fresh one so replacements always win.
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
    // Force the browser to drop any stale decoded frame / cached binding.
    img.removeAttribute("srcset");
    img.removeAttribute("sizes");
    if (img.getAttribute("src") !== src) {
      img.setAttribute("src", src);
    } else {
      img.removeAttribute("src");
      img.setAttribute("src", src);
    }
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

  const legacySplit = (item) => {
    let logo = item.logo_url || null;
    let bg = item.background_image_url || null;
    const raw = String(item.image_url || "").trim();
    if (raw.startsWith("{")) {
      try {
        const packed = JSON.parse(raw);
        if (!logo) logo = packed.logo || null;
        if (!bg) bg = packed.bg || null;
      } catch (_) {}
    } else if (!logo && !bg && raw) {
      const sec = item.section;
      if (sec === "banner" || sec === "top" || sec === "ana") bg = raw;
      else logo = raw;
    }
    return { logo, bg };
  };

  const applyItem = (item) => {
    const nodes = document.querySelectorAll(`[data-slot="${CSS.escape(item.id)}"]`);
    if (!nodes.length) return;
    const { logo, bg } = legacySplit(item);

    nodes.forEach((el) => {
      if (!item.is_active) {
        el.hidden = true;
        el.setAttribute("aria-hidden", "true");
        return;
      }
      el.hidden = false;
      el.removeAttribute("aria-hidden");

      const link = safeHttpUrl(item.url);
      if (link) {
        if (el.tagName === "A") el.href = link;
        el.querySelectorAll("[data-slot-url]").forEach((a) => {
          a.href = link;
        });
      }

      // Apply independently — never copy logo into bg or vice versa.
      applyImageRole(el, "logo", logo, item.updated_at);
      applyImageRole(el, "bg", bg, item.updated_at);

      if (item.title != null && String(item.title).length) {
        el.querySelectorAll("[data-slot-title]").forEach((n) => {
          n.textContent = item.title;
        });
      }
      if (item.subtitle != null && String(item.subtitle).length) {
        el.querySelectorAll("[data-slot-sub]").forEach((n) => {
          n.textContent = item.subtitle;
        });
      }
    });
  };

  try {
    let query = await sb
      .from("site_items")
      .select("id,section,title,subtitle,url,image_url,logo_url,background_image_url,is_active,updated_at");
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
  } catch (_) {
    /* keep hardcoded markup if overlay fails */
  }
})();
