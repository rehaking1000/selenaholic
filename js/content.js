(async () => {
  const cfg =
    typeof window.selenaLoadSupabaseConfig === "function"
      ? await window.selenaLoadSupabaseConfig()
      : window.__SELENA_ENV__ || {};

  const url = String(cfg.supabaseUrl || "").trim();
  const key = String(cfg.supabaseAnonKey || "").trim();
  if (!url || !key || !window.supabase) return;

  const sb = window.supabase.createClient(url, key);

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

      if (item.url) {
        if (el.tagName === "A") el.href = item.url;
        el.querySelectorAll("[data-slot-url]").forEach((a) => {
          a.href = item.url;
        });
      }

      if (item.image_url) {
        if (el.tagName === "IMG") {
          el.src = item.image_url;
        }
        el.querySelectorAll("[data-slot-img]").forEach((img) => {
          img.src = item.image_url;
        });
      }

      if (item.title) {
        el.querySelectorAll("[data-slot-title]").forEach((n) => {
          n.textContent = item.title;
        });
      }
      if (item.subtitle) {
        el.querySelectorAll("[data-slot-sub]").forEach((n) => {
          n.textContent = item.subtitle;
        });
      }
    });
  };

  sb.from("site_items")
    .select("id,title,subtitle,url,image_url,is_active")
    .then(({ data, error }) => {
      if (error || !data) return;
      // RLS returns only active rows to the public; hide managed slots first,
      // then reveal/apply whatever came back so inactive content stays off.
      document.querySelectorAll("[data-slot]").forEach((el) => {
        el.hidden = true;
        el.setAttribute("aria-hidden", "true");
      });
      data.forEach(applyItem);
    })
    .catch(() => {});
})();
