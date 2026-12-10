(() => {
  const ALLOWED = ["image/jpeg", "image/png", "image/webp", "image/gif"];
  const MAX_BYTES = 12 * 1024 * 1024;
  const MAX_EDGE = 2400;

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

  /**
   * Prepare upload without destructive crop.
   * Downscales only when longer edge exceeds MAX_EDGE. Preserves PNG alpha.
   */
  const prepareImageFile = async (file) => {
    if (!file) throw new Error("Dosya seçilmedi.");
    if (!ALLOWED.includes(file.type)) {
      throw new Error("Desteklenen biçimler: PNG, JPG, JPEG, WEBP, GIF.");
    }
    if (file.size > MAX_BYTES) {
      throw new Error(`Dosya çok büyük (${Math.round(file.size / 1024 / 1024)} MB). Limit 12 MB.`);
    }

    // GIF: keep original to preserve animation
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

  const imageStyleFromItem = (item) => {
    const img = item?.image || {};
    const fit = item?.displayMode === "image_only" ? img.fit || "contain" : img.fit || "cover";
    const x = Number.isFinite(img.positionX) ? img.positionX : 50;
    const y = Number.isFinite(img.positionY) ? img.positionY : 50;
    const scale = Number.isFinite(img.scale) && img.scale > 0 ? img.scale : 1;
    const pad = Number.isFinite(img.padding) ? img.padding : 0;
    const radius = Number.isFinite(img.radius) ? img.radius : 0;
    const style = {
      objectFit: fit === "auto" ? "contain" : fit,
      objectPosition: `${x}% ${y}%`,
      transform: scale !== 1 ? `scale(${scale})` : undefined,
      padding: pad ? `${pad}px` : undefined,
      borderRadius: radius ? `${radius}px` : undefined,
    };
    if (img.aspectRatio) style.aspectRatio = String(img.aspectRatio);
    if (img.width) style.width = typeof img.width === "number" ? `${img.width}px` : img.width;
    if (img.height) style.height = typeof img.height === "number" ? `${img.height}px` : img.height;
    return style;
  };

  const styleToCss = (style) =>
    Object.entries(style || {})
      .filter(([, v]) => v != null && v !== "")
      .map(([k, v]) => `${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}:${v}`)
      .join(";");

  window.SelenaImage = {
    ALLOWED,
    prepareImageFile,
    imageStyleFromItem,
    styleToCss,
    loadImage,
  };
})();
