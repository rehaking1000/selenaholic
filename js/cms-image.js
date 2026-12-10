(() => {
  const ALLOWED = ["image/jpeg", "image/png", "image/webp", "image/gif"];
  const MAX_BYTES = 12 * 1024 * 1024;
  const MAX_EDGE = 2400;
  const VIEWPORTS = ["desktop", "tablet", "mobile"];

  const loadImage = (file) =>
    new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Görsel okunamadı. Dosya bozuk veya desteklenmiyor."));
      };
      img.src = url;
    });

  const canvasToBlob = (canvas, type, quality) =>
    new Promise((resolve) => canvas.toBlob(resolve, type, quality));

  const prepareImageFile = async (file) => {
    if (!file) throw new Error("Dosya seçilmedi.");
    if (!ALLOWED.includes(file.type)) {
      throw new Error("Desteklenen biçimler: PNG, JPG, JPEG, WEBP, GIF.");
    }
    if (file.size > MAX_BYTES) {
      throw new Error(`Dosya çok büyük (${Math.round(file.size / 1024 / 1024)} MB). Limit 12 MB.`);
    }

    if (file.type === "image/gif") {
      const img = await loadImage(file);
      const prepared = file;
      prepared.__meta = {
        width: img.width,
        height: img.height,
        originalWidth: img.width,
        originalHeight: img.height,
        resized: false,
        mime: file.type,
      };
      return prepared;
    }

    const img = await loadImage(file);
    const ow = img.width;
    const oh = img.height;
    if (!ow || !oh) throw new Error("Görsel boyutları okunamadı.");

    const long = Math.max(ow, oh);
    let tw = ow;
    let th = oh;
    let resized = false;
    if (long > MAX_EDGE) {
      const scale = MAX_EDGE / long;
      tw = Math.round(ow * scale);
      th = Math.round(oh * scale);
      resized = true;
    }

    const preferPng = file.type === "image/png" || file.type === "image/webp";
    const outType = preferPng ? (file.type === "image/webp" ? "image/webp" : "image/png") : "image/jpeg";

    if (!resized && file.size < 4 * 1024 * 1024) {
      const prepared = file;
      prepared.__meta = {
        width: ow,
        height: oh,
        originalWidth: ow,
        originalHeight: oh,
        resized: false,
        mime: file.type,
      };
      return prepared;
    }

    const canvas = document.createElement("canvas");
    canvas.width = tw;
    canvas.height = th;
    const ctx = canvas.getContext("2d");
    if (outType === "image/jpeg") {
      ctx.fillStyle = "#0a0608";
      ctx.fillRect(0, 0, tw, th);
    }
    ctx.drawImage(img, 0, 0, tw, th);
    let blob = await canvasToBlob(canvas, outType, outType === "image/jpeg" ? 0.92 : 0.96);
    if (!blob) throw new Error("Görsel işlenemedi.");
    if (blob.size > 5 * 1024 * 1024 && outType === "image/jpeg") {
      blob = await canvasToBlob(canvas, outType, 0.82);
    }
    const ext = outType.includes("png") ? "png" : outType.includes("webp") ? "webp" : "jpg";
    const base = (file.name.replace(/\.[^.]+$/, "") || "image").slice(0, 40);
    const prepared = new File([blob], `${base}.${ext}`, { type: outType, lastModified: Date.now() });
    prepared.__meta = {
      width: tw,
      height: th,
      originalWidth: ow,
      originalHeight: oh,
      resized,
      mime: outType,
    };
    return prepared;
  };

  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

  const normalizeConfig = (cfg) => {
    if (window.SelenaCMS?.defaultImage) return window.SelenaCMS.defaultImage(cfg || {});
    return cfg || {};
  };

  const resolveViewport = (cfg, viewport) => {
    const c = normalizeConfig(cfg);
    if (c.mode !== "manual") {
      return { x: 50, y: 50, zoom: 1, fit: c.fit === "cover" ? "cover" : "contain", mode: "auto" };
    }
    const vp = c.viewports?.[viewport] || c.viewports?.desktop || { x: 50, y: 50, zoom: 1 };
    const fit = c.fit === "cover" ? "cover" : c.fit === "auto" ? "contain" : c.fit || "contain";
    return {
      x: clamp(Number(vp.x) || 50, 0, 100),
      y: clamp(Number(vp.y) || 50, 0, 100),
      zoom: clamp(Number(vp.zoom) || 1, 0.5, 3),
      fit,
      mode: "manual",
    };
  };

  /** CSS custom properties for responsive public/preview rendering (all viewports). */
  const cssVarsFromConfig = (cfg) => {
    const c = normalizeConfig(cfg);
    const auto = c.mode !== "manual";
    const fit = auto ? (c.fit === "cover" ? "cover" : "contain") : c.fit === "cover" ? "cover" : "contain";
    const pick = (name) => {
      if (auto) return { x: 50, y: 50, zoom: 1 };
      return c.viewports?.[name] || { x: 50, y: 50, zoom: 1 };
    };
    const d = pick("desktop");
    const t = pick("tablet");
    const m = pick("mobile");
    return {
      "--cms-fit": fit,
      "--cms-pos-x-d": `${clamp(d.x, 0, 100)}%`,
      "--cms-pos-y-d": `${clamp(d.y, 0, 100)}%`,
      "--cms-zoom-d": String(clamp(d.zoom, 0.5, 3)),
      "--cms-pos-x-t": `${clamp(t.x, 0, 100)}%`,
      "--cms-pos-y-t": `${clamp(t.y, 0, 100)}%`,
      "--cms-zoom-t": String(clamp(t.zoom, 0.5, 3)),
      "--cms-pos-x-m": `${clamp(m.x, 0, 100)}%`,
      "--cms-pos-y-m": `${clamp(m.y, 0, 100)}%`,
      "--cms-zoom-m": String(clamp(m.zoom, 0.5, 3)),
    };
  };

  const configForRole = (item, role = "primary") => {
    if (role === "logo") return item?.logoImage || item?.image;
    if (role === "background" || role === "bg") return item?.bgImage || item?.image;
    return item?.image;
  };

  const imageStyleFromItem = (item, role = "primary", viewport = "desktop") => {
    const cfg = configForRole(item, role);
    const resolved = resolveViewport(cfg, viewport);
    const pad = Number.isFinite(cfg?.padding) ? cfg.padding : 0;
    const radius = Number.isFinite(cfg?.radius) ? cfg.radius : 0;
    const vars = cssVarsFromConfig(cfg);
    const style = {
      ...vars,
      objectFit: resolved.fit,
      objectPosition: `${resolved.x}% ${resolved.y}%`,
      transform: `scale(${resolved.zoom})`,
      transformOrigin: `${resolved.x}% ${resolved.y}%`,
      padding: pad ? `${pad}px` : undefined,
      borderRadius: radius ? `${radius}px` : undefined,
    };
    if (cfg?.aspectRatio) style.aspectRatio = String(cfg.aspectRatio);
    if (cfg?.width) style.width = typeof cfg.width === "number" ? `${cfg.width}px` : cfg.width;
    if (cfg?.height) style.height = typeof cfg.height === "number" ? `${cfg.height}px` : cfg.height;
    return style;
  };

  const styleToCss = (style) =>
    Object.entries(style || {})
      .filter(([, v]) => v != null && v !== "")
      .map(([k, v]) => {
        if (k.startsWith("--")) return `${k}:${v}`;
        return `${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}:${v}`;
      })
      .join(";");

  /** Mutate config in place so admin editors keep the same object reference. */
  const ensureMutable = (cfg) => {
    const target = cfg && typeof cfg === "object" ? cfg : {};
    const normalized = normalizeConfig(target);
    target.mode = normalized.mode;
    target.fit = normalized.fit;
    target.padding = normalized.padding;
    target.radius = normalized.radius;
    target.aspectRatio = normalized.aspectRatio;
    target.width = normalized.width;
    target.height = normalized.height;
    target.naturalWidth = normalized.naturalWidth;
    target.naturalHeight = normalized.naturalHeight;
    target.viewports = target.viewports || {};
    VIEWPORTS.forEach((vp) => {
      target.viewports[vp] = {
        x: clamp(Number(target.viewports[vp]?.x ?? normalized.viewports[vp].x), 0, 100),
        y: clamp(Number(target.viewports[vp]?.y ?? normalized.viewports[vp].y), 0, 100),
        zoom: clamp(Number(target.viewports[vp]?.zoom ?? normalized.viewports[vp].zoom), 0.5, 3),
      };
    });
    target.positionX = target.viewports.desktop.x;
    target.positionY = target.viewports.desktop.y;
    target.scale = target.viewports.desktop.zoom;
    return target;
  };

  const resetViewport = (cfg, viewport) => {
    const c = ensureMutable(cfg);
    c.viewports[viewport] = { x: 50, y: 50, zoom: 1 };
    if (viewport === "desktop") {
      c.positionX = 50;
      c.positionY = 50;
      c.scale = 1;
    }
    return c;
  };

  const resetAll = (cfg) => {
    const c = ensureMutable(cfg);
    VIEWPORTS.forEach((vp) => {
      c.viewports[vp] = { x: 50, y: 50, zoom: 1 };
    });
    c.positionX = 50;
    c.positionY = 50;
    c.scale = 1;
    c.mode = "auto";
    return c;
  };

  const setViewportValue = (cfg, viewport, key, value) => {
    const c = ensureMutable(cfg);
    c.mode = "manual";
    const next = { ...c.viewports[viewport] };
    if (key === "zoom") next.zoom = clamp(Number(value) || 1, 0.5, 3);
    else next[key] = clamp(Number(value) || 0, 0, 100);
    c.viewports[viewport] = next;
    if (viewport === "desktop") {
      c.positionX = c.viewports.desktop.x;
      c.positionY = c.viewports.desktop.y;
      c.scale = c.viewports.desktop.zoom;
    }
    return c;
  };

  window.SelenaImage = {
    ALLOWED,
    VIEWPORTS,
    prepareImageFile,
    imageStyleFromItem,
    styleToCss,
    loadImage,
    normalizeConfig,
    ensureMutable,
    resolveViewport,
    cssVarsFromConfig,
    configForRole,
    resetViewport,
    resetAll,
    setViewportValue,
  };
})();
