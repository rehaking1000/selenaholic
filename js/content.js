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
    const safe = safeHttpUrl(src) || String(src || "").trim();
    if (!safe) return "";
    // Relative asset paths stay as-is; remote URLs get a bust token.
    if (!/^https?:\/\//i.test(safe)) return safe;
    const token = updatedAt ? String(Date.parse(updatedAt) || updatedAt) : String(Date.now());
    const join = safe.includes("?") ? "&" : "?";
    return `${safe}${join}v=${encodeURIComponent(token)}`;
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

      if (item.image_url) {
        const src = withCacheBust(item.image_url, item.updated_at);
        if (el.tagName === "IMG") {
          el.src = src;
          el.removeAttribute("srcset");
        }
        el.querySelectorAll("[data-slot-img]").forEach((img) => {
          img.src = src;
          img.removeAttribute("srcset");
        });
      }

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

    // Hide managed slots first, then reveal active rows from Supabase so
    // inactive placements stay off and hardcoded fallbacks do not linger.
    document.querySelectorAll("[data-slot]").forEach((el) => {
      el.hidden = true;
      el.setAttribute("aria-hidden", "true");
    });
    data.forEach(applyItem);
  } catch (_) {
    /* keep hardcoded markup if overlay fails */
  }
})();
