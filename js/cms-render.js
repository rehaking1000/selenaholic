(() => {
  const escapeHtml = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const escapeAttr = (s) => escapeHtml(s).replace(/'/g, "&#39;");

  const safeUrl = (value) => {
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

  const bust = (src, token) => {
    const raw = String(src || "").trim();
    if (!raw) return "";
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw) && !/^https?:\/\//i.test(raw)) return "";
    const t = token || String(Date.now());
    try {
      const base = /^https?:\/\//i.test(raw) ? undefined : window.location.href;
      const u = new URL(raw, base);
      u.searchParams.set("v", t);
      return /^https?:\/\//i.test(raw) ? u.href : `${u.pathname}?${u.searchParams.toString()}`;
    } catch {
      return `${raw.split("?")[0]}?v=${encodeURIComponent(t)}`;
    }
  };

  const textOn = (value, enabled) => enabled && value != null && String(value).length > 0;

  const safeCssColor = (value) => {
    const raw = String(value ?? "").trim();
    if (!raw) return "";
    if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(raw)) return raw;
    if (/^rgba?\(\s*[\d.\s%,.]+\)$/.test(raw)) return raw;
    return "";
  };

  const imgTag = (src, className, item, alt = "", role = "primary") => {
    if (!src) return "";
    const style =
      window.SelenaImage?.styleToCss(window.SelenaImage.imageStyleFromItem(item, role, "desktop")) || "";
    const classes = `${className} cms-pos`.trim();
    const wrap =
      role === "background" || role === "bg"
        ? "cms-media cms-media--bg"
        : role === "logo"
          ? "cms-media cms-media--logo"
          : "cms-media";
    return `<span class="${wrap}"><img class="${escapeAttr(classes)}" src="${escapeAttr(
      bust(src, item.updatedAt || item.id)
    )}" alt="${escapeAttr(alt)}" loading="lazy" style="${escapeAttr(style)}"></span>`;
  };

  const renderCard = (item, layout) => {
    let mode = "custom";
    if (layout === "logo_only") mode = "logo_only";
    else if (layout === "image_only" || item.displayMode === "image_only") mode = "image_only";
    else mode = item.displayMode === "image_only" ? "image_only" : "custom";

    const href = safeUrl(item.url);
    const tag = href ? "a" : "div";
    const hrefAttr = href
      ? ` href="${escapeAttr(href)}" target="_blank" rel="noopener noreferrer"`
      : ` aria-disabled="true"`;

    const border = safeCssColor(item.borderColor) ? `border-color:${safeCssColor(item.borderColor)};` : "";
    const bgc = safeCssColor(item.backgroundColor) ? `background:${safeCssColor(item.backgroundColor)};` : "";
    const color = safeCssColor(item.textColor) ? `color:${safeCssColor(item.textColor)};` : "";
    const sizeBits = [];
    if (Number.isFinite(item.cardHeight)) sizeBits.push(`min-height:${item.cardHeight}px`, `height:${item.cardHeight}px`);
    if (Number.isFinite(item.bannerHeight)) sizeBits.push(`--cms-banner-h:${item.bannerHeight}px`);
    if (Number.isFinite(item.logoSize)) sizeBits.push(`--cms-logo-h:${item.logoSize}px`);
    const sizeStyle = sizeBits.length ? `${sizeBits.join(";")};` : "";
    const fontRaw = String(item.fontSize || "").trim();
    const fontSafe = /^\d+(\.\d+)?(px|rem|em|%)$/i.test(fontRaw)
      ? fontRaw
      : /^\d+(\.\d+)?$/.test(fontRaw)
        ? `${fontRaw}px`
        : "";
    const font = fontSafe ? `font-size:${escapeAttr(fontSafe)};` : "";

    if (mode === "image_only") {
      const src = item.bannerUrl || item.backgroundUrl || item.logoUrl;
      if (!src) return "";
      const ratio =
        item.image?.naturalWidth && item.image?.naturalHeight
          ? `aspect-ratio:${item.image.naturalWidth}/${item.image.naturalHeight};`
          : item.image?.aspectRatio
            ? `aspect-ratio:${escapeAttr(item.image.aspectRatio)};`
            : "";
      return `<${tag} class="cms-card cms-card--image-only" data-item-id="${escapeAttr(item.id)}"${hrefAttr} style="${border}${bgc}${ratio}${sizeStyle}">
        ${imgTag(src, "cms-card__media", item, item.name || "")}
      </${tag}>`;
    }

    if (mode === "logo_only" || layout === "logo_only") {
      const src = item.logoUrl || item.bannerUrl;
      if (!src) return "";
      return `<${tag} class="cms-card cms-card--logo-only" data-item-id="${escapeAttr(item.id)}"${hrefAttr} style="${border}${bgc}${sizeStyle}">
        ${imgTag(src, "cms-card__logo", item, item.name || "", "logo")}
      </${tag}>`;
    }

    // custom content mode — only explicitly enabled pieces
    const showLogo = item.showLogo && item.logoUrl;
    const showTitle = textOn(item.title, item.showTitle);
    const showDesc = textOn(item.description, item.showDescription);
    const showSecondary = textOn(item.secondary, true);
    const showBadge = textOn(item.badge, item.showBadge);
    const showBtn = textOn(item.buttonText, item.showButton);
    const bg = item.backgroundUrl || item.bannerUrl;
    const overlay = Math.max(0, Math.min(1, Number(item.overlayOpacity) || 0));

    const isWide = layout === "list" || layout === "full_banner" || layout === "single";
    const cls = [
      "cms-card",
      "cms-card--custom",
      isWide ? "cms-card--wide" : "cms-card--tile",
      layout === "full_banner" ? "cms-card--bar" : "",
    ]
      .filter(Boolean)
      .join(" ");

    return `<${tag} class="${cls}" data-item-id="${escapeAttr(item.id)}"${hrefAttr} style="${border}${bgc}${color}${font}${sizeStyle}">
      ${bg ? imgTag(bg, "cms-card__bg", item, "", "background") : ""}
      ${overlay > 0 ? `<span class="cms-card__overlay" style="opacity:${overlay}" aria-hidden="true"></span>` : ""}
      <span class="cms-card__body">
        ${showBadge ? `<span class="cms-card__badge">${escapeHtml(item.badge)}</span>` : ""}
        ${showLogo ? imgTag(item.logoUrl, "cms-card__logo", item, "", "logo") : ""}
        ${showTitle ? `<b class="cms-card__title">${escapeHtml(item.title)}</b>` : ""}
        ${showDesc ? `<small class="cms-card__desc">${escapeHtml(item.description)}</small>` : ""}
        ${showSecondary ? `<small class="cms-card__secondary">${escapeHtml(item.secondary)}</small>` : ""}
        ${showBtn ? `<span class="cms-card__btn">${escapeHtml(item.buttonText)}</span>` : ""}
      </span>
    </${tag}>`;
  };

  const REF_LAYOUT = {
    banner: { role: "slider" },
    community_1: { role: "strip" },
    community_2: { role: "strip" },
    featured: { role: "special" },
    cells: { role: "cells" },
    top: { role: "rank", colsD: 2, colsM: 3, gap: 20 },
    ana: { role: "rank", colsD: 3, colsM: 3, gap: 20 },
    gold: { role: "info", colsD: 3, colsM: 3, gap: 18 },
    sponsor: { role: "promo", colsD: 4, colsM: 3, gap: 16 },
  };

  const renderSection = (section) => {
    if (!section?.visible) return "";
    const items = (section.items || []).filter((it) => it.visible);
    if (!items.length && section.layout !== "custom") {
      // empty visible section: skip to avoid blank gaps
      return "";
    }

    const ref = REF_LAYOUT[section.key] || null;
    const layout = ref?.role === "slider" ? "carousel" : section.layout || "grid";
    const colsD = ref?.colsD || section.colsDesktop || 3;
    const colsM = ref?.colsM || section.colsMobile || 1;
    const gap = ref?.gap ?? section.gap ?? 16;
    const colors = section.colors || {};
    const bgSafe = safeCssColor(colors.background);
    const borderSafe = safeCssColor(colors.border);
    const accentSafe = safeCssColor(colors.accent);
    const shellStyle = [
      bgSafe ? `background:${bgSafe}` : "",
      borderSafe ? `border-color:${borderSafe}` : "",
      section.backgroundImage
        ? `background-image:url('${escapeAttr(bust(section.backgroundImage, section.id))}')`
        : "",
      `--cms-cols-d:${colsD}`,
      `--cms-cols-m:${colsM}`,
      `--cms-gap:${gap}px`,
      accentSafe ? `--cms-accent:${accentSafe}` : "",
    ]
      .filter(Boolean)
      .join(";");

    const titleHtml = section.showSectionTitle
      ? `<div class="cms-sec__title"><span class="dot"></span>${escapeHtml(section.name)}${
          section.description ? ` <i>${escapeHtml(section.description)}</i>` : ""
        }</div>`
      : "";

    const roleClass = ref ? ` cms-sec--role-${ref.role}` : "";

    if (layout === "carousel" || layout === "slider") {
      const slides = items
        .map((it) => {
          const banner = it.bannerUrl || it.backgroundUrl || it.logoUrl;
          const slideItem = banner ? { ...it, displayMode: "image_only", bannerUrl: banner } : it;
          return `<div class="cms-slide">${renderCard(slideItem, "image_only")}</div>`;
        })
        .join("");
      const dots = items
        .map((_, i) => `<button type="button" data-dot="${i}" aria-label="Slayt ${i + 1}"></button>`)
        .join("");
      return `<div class="cms-sec cms-sec--carousel${roleClass}" data-section-id="${escapeAttr(section.id)}" style="${shellStyle}">
        ${titleHtml}
        <div class="cms-car" data-cms-carousel>
          <div class="cms-trk">${slides}</div>
          <button class="cms-arw l" type="button" aria-label="Önceki">‹</button>
          <button class="cms-arw r" type="button" aria-label="Sonraki">›</button>
          <div class="cms-dts">${dots}</div>
        </div>
      </div>`;
    }

    if (ref?.role === "strip") {
      const cards = items
        .map((it) => {
          const banner = it.bannerUrl || it.backgroundUrl;
          if (banner) return renderCard({ ...it, displayMode: "image_only", bannerUrl: banner }, "image_only");
          return renderCard(it, "full_banner");
        })
        .join("");
      return `<div class="cms-sec cms-sec--strip${roleClass}" data-section-id="${escapeAttr(section.id)}" style="${shellStyle}">
        ${titleHtml}
        <div class="cms-sec__list">${cards}</div>
      </div>`;
    }

    if (ref?.role === "cells") {
      const cells = items
        .map((it) => {
          const href = safeUrl(it.url);
          const tag = href ? "a" : "div";
          const hrefAttr = href ? ` href="${escapeAttr(href)}" target="_blank" rel="noopener noreferrer"` : "";
          const logo = it.logoUrl ? imgTag(it.logoUrl, "cms-card__logo", it, it.name || "", "logo") : "";
          const title = it.title ? `<b>${escapeHtml(it.title)}</b>` : "";
          const desc = it.description ? `<small>${escapeHtml(it.description)}</small>` : "";
          return `<${tag} class="cms-cell"${hrefAttr} data-item-id="${escapeAttr(it.id)}">${logo}${title}${desc}</${tag}>`;
        })
        .join("");
      return `<div class="cms-sec cms-sec--cells${roleClass}" data-section-id="${escapeAttr(section.id)}" style="${shellStyle}">
        ${titleHtml}
        <div class="cms-cellrow">${cells}</div>
      </div>`;
    }

    const cardLayout = ref?.role === "special" ? "list" : layout;
    const gridLayouts = new Set(["grid", "logo_only", "image_only", "custom", "single"]);
    const listLayouts = new Set(["list", "full_banner"]);
    const bodyClass = listLayouts.has(cardLayout) ? "cms-sec__list" : "cms-sec__grid";
    const roleCard = ref?.role === "rank" ? "rank" : ref?.role === "info" ? "info" : ref?.role === "promo" ? "promo" : ref?.role === "special" ? "special" : "";

    const cards = items
      .map((it) => {
        const html = renderCard(it, cardLayout);
        return roleCard ? html.replace('class="cms-card', `class="cms-card cms-card--${roleCard}`) : html;
      })
      .join("");
    return `<div class="cms-sec cms-sec--${escapeAttr(cardLayout)}${roleClass}" data-section-id="${escapeAttr(section.id)}" style="${shellStyle}">
      ${titleHtml}
      <div class="${bodyClass}">${cards}</div>
    </div>`;
  };

  const bindCarousels = (root) => {
    root.querySelectorAll("[data-cms-carousel]").forEach((car) => {
      const trk = car.querySelector(".cms-trk");
      if (!trk || !trk.children.length) return;
      const n = trk.children.length;
      const dots = [...car.querySelectorAll(".cms-dts button")];
      let i = 0;
      let timer = 0;
      const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const go = (k) => {
        i = ((k % n) + n) % n;
        [...trk.children].forEach((c) => {
          c.style.transform = `translateX(-${i * 100}%)`;
        });
        dots.forEach((d, j) => d.classList.toggle("on", j === i));
      };
      const auto = () => {
        clearInterval(timer);
        if (!reduce && n > 1) timer = setInterval(() => go(i + 1), 5000);
      };
      car.querySelector(".cms-arw.l")?.addEventListener("click", () => {
        go(i - 1);
        auto();
      });
      car.querySelector(".cms-arw.r")?.addEventListener("click", () => {
        go(i + 1);
        auto();
      });
      dots.forEach((d, j) =>
        d.addEventListener("click", () => {
          go(j);
          auto();
        })
      );
      let x0 = null;
      car.addEventListener(
        "touchstart",
        (e) => {
          x0 = e.touches[0].clientX;
        },
        { passive: true }
      );
      car.addEventListener("touchend", (e) => {
        if (x0 == null) return;
        const dx = e.changedTouches[0].clientX - x0;
        if (Math.abs(dx) > 40) {
          go(i + (dx < 0 ? 1 : -1));
          auto();
        }
        x0 = null;
      });
      go(0);
      auto();
    });
  };

  const renderDocument = (doc, mount) => {
    if (!mount) return;
    const CMS = window.SelenaCMS;
    const sections = CMS ? CMS.visibleSections(doc) : doc.sections || [];
    mount.innerHTML = sections.map(renderSection).join("");
    bindCarousels(mount);
  };

  const loadPublishedDoc = async () => {
    const CMS = window.SelenaCMS;
    const seed = () => CMS.normalizeDoc(window.__SELENA_CMS_SEED__);
    try {
      const cfg =
        typeof window.selenaLoadSupabaseConfig === "function"
          ? await window.selenaLoadSupabaseConfig()
          : window.__SELENA_ENV__ || {};
      const url = String(cfg.supabaseUrl || "").trim();
      const key = String(cfg.supabaseAnonKey || "").trim();
      if (!url || !key || !window.supabase) return seed();

      const sb = window.supabase.createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await sb
        .from("site_items")
        .select("id,image_url,updated_at,is_active")
        .eq("id", CMS.DOC_PUBLISHED)
        .eq("is_active", true)
        .maybeSingle();
      if (!error && data) {
        const doc = CMS.parseDocRow(data);
        if (doc && Array.isArray(doc.sections) && doc.sections.length) return doc;
      }

      // Optional storage mirror (requires media bucket to allow application/json).
      try {
        const { data: file, error: fileErr } = await sb.storage.from("media").download("cms/published.json");
        if (!fileErr && file) {
          const text = await file.text();
          const parsed = JSON.parse(text);
          const doc = CMS.normalizeDoc(parsed);
          if (doc.sections?.length) return doc;
        }
      } catch (_) {
        /* fall through to seed */
      }
      return seed();
    } catch {
      return seed();
    }
  };

  const applySocial = (doc) => {
    const rows = Array.isArray(doc?.social) ? doc.social : null;
    if (!rows) return;
    const cards = [...document.querySelectorAll("#sosyal .sc")];
    rows.forEach((row, i) => {
      const card = cards[i];
      if (!card) return;
      card.hidden = row.visible === false;
      if (row.visible === false) return;
      const href = safeUrl(row.url);
      if (card.tagName === "A") {
        if (href) {
          card.href = href;
          card.classList.remove("nolink");
        }
      }
      const handle = card.querySelector("h4");
      const desc = card.querySelector("p");
      const cta = card.querySelector(".go");
      const img = card.querySelector("img");
      if (handle && row.handle) handle.textContent = row.handle;
      if (desc && row.description) desc.textContent = row.description;
      if (cta && row.cta) cta.textContent = row.cta;
      if (img && row.image) img.src = bust(row.image, doc.updatedAt || row.id);
    });
  };

  const bootPublic = async () => {
    const mount = document.getElementById("cms-wall");
    if (!mount) return;
    let stamp = "";
    const paint = async () => {
      const doc = await loadPublishedDoc();
      const next = String(doc?.updatedAt || "seed");
      if (stamp && next === stamp && mount.querySelector(".cms-sec")) return;
      stamp = next;
      renderDocument(doc, mount);
      applySocial(doc);
    };
    await paint();
    window.setInterval(() => {
      paint().catch(() => {});
    }, 4000);
  };

  window.SelenaRender = {
    renderDocument,
    renderSection,
    renderCard,
    bindCarousels,
    loadPublishedDoc,
    bootPublic,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      if (document.getElementById("cms-wall")) bootPublic();
    });
  } else if (document.getElementById("cms-wall")) {
    bootPublic();
  }
})();
