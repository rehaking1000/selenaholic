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
    const absolute = safeHttpUrl(raw);
    const safe = absolute || raw;
    if (!/^https?:\/\//i.test(safe) && !safe.startsWith("/") && !safe.startsWith("assets/")) {
      // Reject javascript:/data: and other schemes on unresolved values
      if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(safe)) return "";
    }
    if (!/^https?:\/\//i.test(safe)) return safe;
    const token = updatedAt ? String(Date.parse(updatedAt) || updatedAt) : String(Date.now());
    const join = safe.includes("?") ? "&" : "?";
    return `${safe}${join}v=${encodeURIComponent(token)}`;
  };

  const setSlotImage = (el, imageUrl, updatedAt) => {
    const imgs = [];
    if (el.tagName === "IMG" && el.hasAttribute("data-slot-img")) imgs.push(el);
    el.querySelectorAll("[data-slot-img]").forEach((img) => imgs.push(img));

    const media = el.querySelectorAll("[data-slot-media]");
    const placeholders = el.querySelectorAll("[data-slot-img-ph]");

    if (imageUrl) {
      const src = withCacheBust(imageUrl, updatedAt);
      if (!src) return;
      el.classList.add("has-slot-img");
      media.forEach((m) => {
        m.hidden = false;
      });
      placeholders.forEach((ph) => {
        ph.hidden = true;
      });
      imgs.forEach((img) => {
        img.hidden = false;
        img.removeAttribute("hidden");
        img.src = src;
        img.removeAttribute("srcset");
        img.style.objectFit = img.style.objectFit || "";
      });
      return;
    }

    // No custom image: restore defaults / hide optional media
    el.classList.remove("has-slot-img");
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
        img.src = fallback;
        return;
      }
      // Optional placements (community / open feature logos): clear and hide
      img.removeAttribute("src");
      img.hidden = true;
    });
  };

  const applyItem = (item) => {
    const nodes = document.querySelectorAll(`[data-slot="${CSS.escape(item.id)}"]`);
    if (!nodes.length) return;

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

      setSlotImage(el, item.image_url, item.updated_at);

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
    const { data, error } = await sb
      .from("site_items")
      .select("id,title,subtitle,url,image_url,is_active,updated_at");
    if (error || !data) return;

    document.querySelectorAll("[data-slot]").forEach((el) => {
      el.hidden = true;
      el.setAttribute("aria-hidden", "true");
    });
    data.forEach(applyItem);
  } catch (_) {
    /* keep hardcoded markup if overlay fails */
  }
})();
