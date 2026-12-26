(() => {
  const DOC_PUBLISHED = "cms_doc_published";
  const DOC_DRAFT = "cms_doc_draft";
  const LAYOUTS = [
    "full_banner",
    "single",
    "grid",
    "slider",
    "carousel",
    "list",
    "logo_only",
    "image_only",
    "custom",
  ];

  const uid = (prefix = "id") =>
    `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;

  const clone = (v) => JSON.parse(JSON.stringify(v));

  const defaultViewport = (x = 50, y = 50, zoom = 1) => ({
    x: Number.isFinite(x) ? x : 50,
    y: Number.isFinite(y) ? y : 50,
    zoom: Number.isFinite(zoom) && zoom > 0 ? zoom : 1,
  });

  const defaultImage = (partial = {}) => {
    const base = {
      mode: "auto", // auto | manual
      fit: "contain", // contain | cover | auto
      positionX: 50,
      positionY: 50,
      scale: 1,
      padding: 0,
      radius: 0,
      aspectRatio: null,
      width: null,
      height: null,
      naturalWidth: null,
      naturalHeight: null,
      viewports: {
        desktop: defaultViewport(),
        tablet: defaultViewport(),
        mobile: defaultViewport(),
      },
    };
    const merged = { ...base, ...(partial || {}) };
    const vp = partial?.viewports || {};
    const legacyX = Number.isFinite(partial?.positionX) ? partial.positionX : 50;
    const legacyY = Number.isFinite(partial?.positionY) ? partial.positionY : 50;
    const legacyZ = Number.isFinite(partial?.scale) && partial.scale > 0 ? partial.scale : 1;
    merged.viewports = {
      desktop: defaultViewport(vp.desktop?.x ?? legacyX, vp.desktop?.y ?? legacyY, vp.desktop?.zoom ?? legacyZ),
      tablet: defaultViewport(vp.tablet?.x ?? legacyX, vp.tablet?.y ?? legacyY, vp.tablet?.zoom ?? legacyZ),
      mobile: defaultViewport(vp.mobile?.x ?? legacyX, vp.mobile?.y ?? legacyY, vp.mobile?.zoom ?? legacyZ),
    };
    merged.mode = partial?.mode === "manual" ? "manual" : "auto";
    if (!["auto", "contain", "cover"].includes(merged.fit)) merged.fit = "contain";
    // Keep flat legacy mirrors in sync with desktop for older readers.
    merged.positionX = merged.viewports.desktop.x;
    merged.positionY = merged.viewports.desktop.y;
    merged.scale = merged.viewports.desktop.zoom;
    return merged;
  };

  const defaultItem = (partial = {}) => ({
    id: uid("item"),
    legacyId: null,
    name: "Yeni sponsor",
    title: null,
    description: null,
    secondary: null,
    badge: null,
    buttonText: null,
    url: null,
    logoUrl: null,
    bannerUrl: null,
    backgroundUrl: null,
    displayMode: "custom",
    visible: true,
    sortOrder: 1000,
    borderColor: null,
    backgroundColor: null,
    textColor: null,
    overlayOpacity: 0,
    showLogo: false,
    showTitle: false,
    showDescription: false,
    showBadge: false,
    showButton: false,
    fontSize: null,
    cardHeight: null,
    logoSize: null,
    bannerHeight: null,
    image: defaultImage(),
    logoImage: defaultImage({ fit: "contain", mode: "auto" }),
    bgImage: defaultImage({ fit: "cover", mode: "auto" }),
    ...partial,
    image: defaultImage(partial.image || {}),
    logoImage: defaultImage(partial.logoImage || { fit: "contain" }),
    bgImage: defaultImage(partial.bgImage || { fit: "cover" }),
  });

  const defaultSection = (partial = {}) => ({
    id: uid("sec"),
    key: partial.key || uid("key"),
    name: "Yeni bölüm",
    description: "",
    icon: "grid",
    layout: "grid",
    sortOrder: 1000,
    visible: true,
    colors: { accent: "", border: "", background: "" },
    backgroundImage: null,
    colsDesktop: 3,
    colsMobile: 1,
    gap: 16,
    showSectionTitle: true,
    items: [],
    ...partial,
    colors: { accent: "", border: "", background: "", ...(partial.colors || {}) },
    items: Array.isArray(partial.items) ? partial.items.map((it) => defaultItem(it)) : [],
  });

  const DEFAULT_SOCIAL = [
    { id: "soc_kb_ig", platform: "Instagram", handle: "@kendinebayan", description: "Reels, karuseller, hikâye anketleri.", url: "https://instagram.com/kendinebayan", image: "assets/social-kendinebayan-ig.webp", cta: "Takip et ↗", visible: true },
    { id: "soc_ss_ig", platform: "Instagram", handle: "@selenaspor", description: "Spor gündemi, maç haberleri ve transfer kulisi.", url: "https://instagram.com/selenaspor", image: "assets/social-selenaspor-ig.webp", cta: "Takip et ↗", visible: true },
    { id: "soc_ss_tt", platform: "TikTok", handle: "@selenaspor", description: "Futbol gündemi ve SelenaSpor belgeselleri.", url: "https://www.tiktok.com/@selenaspor", image: "assets/social-selenaspor-tt.webp", cta: "Takip et ↗", visible: true },
    { id: "soc_ss_yt", platform: "YouTube", handle: "@selenaspor", description: "Belgesel bölümleri, analiz ve gündem.", url: "https://www.youtube.com/@selenaspor", image: "assets/social-selenaspor-yt.webp", cta: "Abone ol ↗", visible: true },
    { id: "soc_mag", platform: "Instagram", handle: "@selenamagazin", description: "Magazin gündemi, ünlüler ve gece hayatı.", url: "", image: "assets/social-selenamagazin.webp", cta: "", visible: true },
    { id: "soc_news", platform: "Instagram", handle: "@selenahaber", description: "Günün haberleri, kısa ve net.", url: "", image: "assets/social-selenahaber.webp", cta: "", visible: true },
    { id: "soc_kb_tt", platform: "TikTok", handle: "@kendinebayan", description: "Bölüm kesitleri ve trend sesler.", url: "https://www.tiktok.com/@kendinebayan", image: "assets/social-kendinebayan-tt.webp", cta: "Takip et ↗", visible: true },
    { id: "soc_kb_yt", platform: "YouTube", handle: "@kendinebayan", description: "Shorts bölümleri ve sezon derlemeleri.", url: "https://www.youtube.com/@kendinebayan", image: "assets/social-kendinebayan-yt.webp", cta: "Abone ol ↗", visible: true },
    { id: "soc_kb_x", platform: "X", handle: "@kendinebayan", description: "Anlık paylaşımlar ve takipçi sohbetleri.", url: "https://x.com/kendinebayan", image: "assets/social-kendinebayan-x.webp", cta: "Takip et ↗", visible: true },
    { id: "soc_tg", platform: "Telegram", handle: "@selenasocial", description: "Sponsorluk ve iş birlikleri.", url: "https://t.me/selenasocial", image: "assets/social-telegram.webp", cta: "Yaz ↗", visible: true },
  ];

  const normalizeSocial = (raw) => {
    const src = Array.isArray(raw) && raw.length ? raw : DEFAULT_SOCIAL;
    return src.map((row, i) => {
      const base = DEFAULT_SOCIAL[i] || {};
      return {
        id: String(row?.id || base.id || uid("soc")),
        platform: String(row?.platform ?? base.platform ?? ""),
        handle: String(row?.handle ?? base.handle ?? ""),
        description: String(row?.description ?? base.description ?? ""),
        url: String(row?.url ?? base.url ?? ""),
        image: String(row?.image ?? base.image ?? ""),
        cta: String(row?.cta ?? base.cta ?? ""),
        visible: row?.visible !== false,
      };
    });
  };

  const emptyDoc = () => ({
    v: 2,
    updatedAt: null,
    sections: [],
    social: null,
  });

  const normalizeItem = (raw) => {
    const it = defaultItem(raw || {});
    // Intentional empties stay empty — never restore defaults from missing fields once set null.
    it.title = raw && "title" in raw ? raw.title : it.title;
    it.description = raw && "description" in raw ? raw.description : it.description;
    it.secondary = raw && "secondary" in raw ? raw.secondary : it.secondary;
    it.badge = raw && "badge" in raw ? raw.badge : it.badge;
    it.buttonText = raw && "buttonText" in raw ? raw.buttonText : it.buttonText;
    it.url = raw && "url" in raw ? raw.url : it.url;
    it.logoUrl = raw && "logoUrl" in raw ? raw.logoUrl : it.logoUrl;
    it.bannerUrl = raw && "bannerUrl" in raw ? raw.bannerUrl : it.bannerUrl;
    it.backgroundUrl = raw && "backgroundUrl" in raw ? raw.backgroundUrl : it.backgroundUrl;
    it.displayMode = raw?.displayMode === "image_only" ? "image_only" : "custom";
    it.visible = raw?.visible !== false;
    it.showLogo = Boolean(raw?.showLogo);
    it.showTitle = Boolean(raw?.showTitle);
    it.showDescription = Boolean(raw?.showDescription);
    it.showBadge = Boolean(raw?.showBadge);
    it.showButton = Boolean(raw?.showButton);
    it.overlayOpacity = Number(raw?.overlayOpacity ?? 0);
    if (!Number.isFinite(it.overlayOpacity)) it.overlayOpacity = 0;
    const sizeOrNull = (value, min, max) => {
      if (value == null || value === "") return null;
      const n = Number(value);
      if (!Number.isFinite(n)) return null;
      return Math.max(min, Math.min(max, Math.round(n)));
    };
    it.cardHeight = sizeOrNull(raw?.cardHeight, 48, 720);
    it.logoSize = sizeOrNull(raw?.logoSize, 16, 240);
    it.bannerHeight = sizeOrNull(raw?.bannerHeight, 48, 720);
    it.image = defaultImage(raw?.image || {});
    it.logoImage = defaultImage(raw?.logoImage || { fit: "contain" });
    it.bgImage = defaultImage(raw?.bgImage || { fit: "cover" });
    return it;
  };

  const normalizeSection = (raw) => {
    const sec = defaultSection({ ...(raw || {}), items: [] });
    sec.items = Array.isArray(raw?.items) ? raw.items.map(normalizeItem) : [];
    sec.layout = LAYOUTS.includes(raw?.layout) ? raw.layout : "grid";
    sec.visible = raw?.visible !== false;
    sec.colsDesktop = Math.max(1, Math.min(8, Number(raw?.colsDesktop) || 3));
    sec.colsMobile = Math.max(1, Math.min(4, Number(raw?.colsMobile) || 1));
    sec.gap = Math.max(0, Math.min(64, Number(raw?.gap) || 16));
    // Explicit false must win. Only show when the stored value is strictly true.
    sec.showSectionTitle = raw?.showSectionTitle === true;
    return sec;
  };

  const normalizeDoc = (raw) => {
    const seed = window.__SELENA_CMS_SEED__;
    if (!raw || !Array.isArray(raw.sections)) {
      return normalizeDoc(seed || emptyDoc());
    }
    return {
      v: 2,
      updatedAt: raw.updatedAt || null,
      sections: raw.sections.map(normalizeSection).sort((a, b) => a.sortOrder - b.sortOrder),
      social: Array.isArray(raw.social) ? normalizeSocial(raw.social) : null,
    };
  };

  const sortInPlace = (doc) => {
    doc.sections.sort((a, b) => a.sortOrder - b.sortOrder);
    doc.sections.forEach((s) => s.items.sort((a, b) => a.sortOrder - b.sortOrder));
    return doc;
  };

  const visibleSections = (doc) =>
    sortInPlace(clone(doc)).sections.filter((s) => s.visible).map((s) => ({
      ...s,
      items: s.items.filter((it) => it.visible),
    }));

  const parseDocRow = (row) => {
    if (!row) return null;
    const raw = row.image_url || row.title || "";
    if (typeof raw !== "string" || !raw.trim().startsWith("{")) return null;
    try {
      return normalizeDoc(JSON.parse(raw));
    } catch {
      return null;
    }
  };

  const packDocRow = (id, doc, { draft }) => ({
    id,
    section: "cms",
    label: draft ? "CMS Draft" : "CMS Published",
    title: null,
    subtitle: null,
    url: null,
    image_url: JSON.stringify(doc),
    logo_url: null,
    background_image_url: null,
    is_active: !draft,
    sort_order: draft ? -2 : -1,
    updated_at: new Date().toISOString(),
  });

  const moveItem = (doc, itemId, toSectionId, toIndex = null) => {
    let found = null;
    for (const sec of doc.sections) {
      const idx = sec.items.findIndex((it) => it.id === itemId);
      if (idx >= 0) {
        found = sec.items.splice(idx, 1)[0];
        break;
      }
    }
    if (!found) return false;
    const dest = doc.sections.find((s) => s.id === toSectionId);
    if (!dest) return false;
    if (toIndex == null || toIndex < 0 || toIndex > dest.items.length) dest.items.push(found);
    else dest.items.splice(toIndex, 0, found);
    dest.items.forEach((it, i) => {
      it.sortOrder = (i + 1) * 10;
    });
    return true;
  };

  const reorderSection = (doc, sectionId, dir) => {
    sortInPlace(doc);
    const idx = doc.sections.findIndex((s) => s.id === sectionId);
    if (idx < 0) return false;
    const j = idx + dir;
    if (j < 0 || j >= doc.sections.length) return false;
    const tmp = doc.sections[idx];
    doc.sections[idx] = doc.sections[j];
    doc.sections[j] = tmp;
    doc.sections.forEach((s, i) => {
      s.sortOrder = (i + 1) * 10;
    });
    return true;
  };

  const reorderItem = (doc, itemId, dir) => {
    for (const sec of doc.sections) {
      const idx = sec.items.findIndex((it) => it.id === itemId);
      if (idx < 0) continue;
      const j = idx + dir;
      if (j < 0 || j >= sec.items.length) return false;
      const tmp = sec.items[idx];
      sec.items[idx] = sec.items[j];
      sec.items[j] = tmp;
      sec.items.forEach((it, i) => {
        it.sortOrder = (i + 1) * 10;
      });
      return true;
    }
    return false;
  };

  window.SelenaCMS = {
    DOC_PUBLISHED,
    DOC_DRAFT,
    LAYOUTS,
    uid,
    clone,
    defaultItem,
    defaultSection,
    defaultImage,
    defaultViewport,
    emptyDoc,
    normalizeDoc,
    normalizeSocial,
    DEFAULT_SOCIAL,
    normalizeItem,
    normalizeSection,
    sortInPlace,
    visibleSections,
    parseDocRow,
    packDocRow,
    moveItem,
    reorderSection,
    reorderItem,
  };
})();
