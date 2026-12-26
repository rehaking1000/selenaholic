(() => {
  const escapeHtml = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  const escapeAttr = (s) => escapeHtml(s).replace(/'/g, "&#39;");

  const VP_LABELS = {
    desktop: "Bilgisayar Görünümü",
    tablet: "Tablet Görünümü",
    mobile: "Telefon Görünümü",
  };

  /**
   * Reusable interactive image position/zoom editor.
   * Mutates `config` in place and calls onChange after each update.
   */
  const mount = (host, options = {}) => {
    if (!host) return null;
    const {
      src = "",
      config,
      onChange = () => {},
      aspect = "16 / 9",
      title = "Görsel Konumlandırma",
    } = options;

    let viewport = options.viewport || "desktop";
    // Keep the caller's object reference so drag/slider updates persist.
    const cfg = window.SelenaImage.ensureMutable(config || {});

    const syncLegacy = () => {
      cfg.positionX = cfg.viewports.desktop.x;
      cfg.positionY = cfg.viewports.desktop.y;
      cfg.scale = cfg.viewports.desktop.zoom;
      if (config) Object.assign(config, cfg);
    };

    const emit = () => {
      syncLegacy();
      paint();
      onChange(cfg, viewport);
    };

    const modeName = `pos-mode-${Math.random().toString(36).slice(2, 9)}`;
    host.classList.add("cms-pos-editor");
    host.innerHTML = `
      <div class="cms-pos-editor__head">
        <h4>${escapeHtml(title)}</h4>
        <p class="field-hint">Orijinal dosya değişmez. Konum ve yakınlaştırma yalnızca gösterim ayarıdır.</p>
      </div>
      <div class="cms-pos-modes" role="group" aria-label="Boyutlandırma modu">
        <label><input type="radio" name="${modeName}" value="auto" ${cfg.mode !== "manual" ? "checked" : ""}> Otomatik Boyutlandırma</label>
        <label><input type="radio" name="${modeName}" value="manual" ${cfg.mode === "manual" ? "checked" : ""}> Manuel Konumlandırma</label>
      </div>
      <div class="cms-pos-vps" role="tablist">
        ${["desktop", "tablet", "mobile"]
          .map(
            (vp) =>
              `<button type="button" class="cms-pos-vp ${vp === viewport ? "on" : ""}" data-vp="${vp}">${VP_LABELS[vp]}</button>`
          )
          .join("")}
      </div>
      <div class="cms-pos-stage" style="aspect-ratio:${escapeAttr(aspect)}" data-stage>
        ${
          src
            ? `<img data-pos-img alt="" draggable="false" src="${escapeAttr(src)}">`
            : `<div class="cms-pos-empty">Önce bir görsel yükleyin</div>`
        }
        <div class="cms-pos-hint" data-hint>Sürükleyerek konumlandırın</div>
      </div>
      <div class="cms-pos-sliders">
        <label>Sağa / Sola
          <input type="range" min="0" max="100" step="1" data-slider="x">
        </label>
        <label>Yukarı / Aşağı
          <input type="range" min="0" max="100" step="1" data-slider="y">
        </label>
        <label>Yakınlaştır / Uzaklaştır
          <input type="range" min="50" max="300" step="1" data-slider="zoom">
        </label>
      </div>
      <div class="cms-pos-actions">
        <button type="button" class="btn ghost" data-act="reset">Konumu Sıfırla</button>
        <button type="button" class="btn soft" data-act="apply">Uygula</button>
      </div>
      <p class="field-hint" data-status>Önizleme anlık güncellenir.</p>
    `;

    const img = host.querySelector("[data-pos-img]");
    const stage = host.querySelector("[data-stage]");
    const status = host.querySelector("[data-status]");
    const hint = host.querySelector("[data-hint]");
    const sliderX = host.querySelector('[data-slider="x"]');
    const sliderY = host.querySelector('[data-slider="y"]');
    const sliderZ = host.querySelector('[data-slider="zoom"]');

    const currentVp = () => cfg.viewports[viewport];

    const paint = () => {
      const resolved = window.SelenaImage.resolveViewport(cfg, viewport);
      if (img) {
        const style = window.SelenaImage.styleToCss({
          ...window.SelenaImage.cssVarsFromConfig(cfg),
          objectFit: resolved.fit,
          objectPosition: `${resolved.x}% ${resolved.y}%`,
          transform: `scale(${resolved.zoom})`,
          transformOrigin: `${resolved.x}% ${resolved.y}%`,
        });
        img.setAttribute("style", style);
        img.className = "cms-pos";
      }
      if (stage) stage.dataset.mode = cfg.mode;
      sliderX.value = String(Math.round(currentVp().x));
      sliderY.value = String(Math.round(currentVp().y));
      sliderZ.value = String(Math.round(currentVp().zoom * 100));
      const manual = cfg.mode === "manual";
      [sliderX, sliderY, sliderZ].forEach((el) => {
        el.disabled = !manual || !img;
      });
      if (hint) hint.hidden = !manual || !img;
      host.querySelectorAll(".cms-pos-vp").forEach((b) => b.classList.toggle("on", b.dataset.vp === viewport));
    };

    host.querySelectorAll('.cms-pos-modes input[type="radio"]').forEach((radio) => {
      radio.addEventListener("change", () => {
        if (!radio.checked) return;
        cfg.mode = radio.value === "manual" ? "manual" : "auto";
        if (cfg.mode === "auto") {
          window.SelenaImage.resetAll(cfg);
          cfg.mode = "auto";
        }
        emit();
        status.textContent =
          cfg.mode === "manual"
            ? "Manuel konumlandırma açık — sürükleyin veya kaydırıcıları kullanın."
            : "Otomatik boyutlandırma — görselin tamamı oran korunarak gösterilir.";
      });
    });

    host.querySelectorAll(".cms-pos-vp").forEach((btn) => {
      btn.addEventListener("click", () => {
        viewport = btn.dataset.vp;
        paint();
        status.textContent = `${VP_LABELS[viewport]} düzenleniyor.`;
      });
    });

    const onSlider = (key) => (e) => {
      cfg.mode = "manual";
      if (key === "zoom") {
        window.SelenaImage.setViewportValue(cfg, viewport, "zoom", Number(e.target.value) / 100);
      } else {
        window.SelenaImage.setViewportValue(cfg, viewport, key, Number(e.target.value));
      }
      emit();
    };
    sliderX.addEventListener("input", onSlider("x"));
    sliderY.addEventListener("input", onSlider("y"));
    sliderZ.addEventListener("input", onSlider("zoom"));

    // Drag / touch
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const onDown = (clientX, clientY) => {
      if (!img || cfg.mode !== "manual") return;
      dragging = true;
      lastX = clientX;
      lastY = clientY;
      stage.classList.add("is-dragging");
    };
    const onMove = (clientX, clientY) => {
      if (!dragging || !stage) return;
      const rect = stage.getBoundingClientRect();
      const dx = ((clientX - lastX) / Math.max(rect.width, 1)) * 100;
      const dy = ((clientY - lastY) / Math.max(rect.height, 1)) * 100;
      lastX = clientX;
      lastY = clientY;
      // Dragging image content: move opposite to pointer feels natural for object-position
      const vp = currentVp();
      window.SelenaImage.setViewportValue(cfg, viewport, "x", vp.x - dx);
      window.SelenaImage.setViewportValue(cfg, viewport, "y", vp.y - dy);
      emit();
    };
    const onUp = () => {
      dragging = false;
      stage?.classList.remove("is-dragging");
    };

    stage?.addEventListener("pointerdown", (e) => {
      if (e.button != null && e.button !== 0) return;
      onDown(e.clientX, e.clientY);
      try {
        e.preventDefault();
        stage.setPointerCapture?.(e.pointerId);
      } catch (_) {
        /* ignore capture errors in some environments */
      }
    });
    stage?.addEventListener("pointermove", (e) => onMove(e.clientX, e.clientY));
    stage?.addEventListener("pointerup", onUp);
    stage?.addEventListener("pointercancel", onUp);
    // Mouse fallback for environments with incomplete PointerEvent support
    stage?.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      onDown(e.clientX, e.clientY);
      const move = (ev) => onMove(ev.clientX, ev.clientY);
      const up = () => {
        onUp();
        window.removeEventListener("mousemove", move);
        window.removeEventListener("mouseup", up);
      };
      window.addEventListener("mousemove", move);
      window.addEventListener("mouseup", up);
    });

    host.querySelector('[data-act="reset"]')?.addEventListener("click", () => {
      window.SelenaImage.resetAll(cfg);
      emit();
      status.textContent = "Konum sıfırlandı (otomatik boyutlandırma).";
    });
    host.querySelector('[data-act="apply"]')?.addEventListener("click", () => {
      emit();
      status.textContent = "Konum uygulandı. Taslağı kaydetmeyi / yayınlamayı unutmayın.";
    });

    paint();
    return {
      update({ src: nextSrc, config: nextCfg, viewport: nextVp }) {
        if (nextCfg) {
          cfg = window.SelenaImage.normalizeConfig(nextCfg);
          Object.assign(config || {}, cfg);
        }
        if (nextVp) viewport = nextVp;
        if (nextSrc != null && img) img.src = nextSrc;
        paint();
      },
      destroy() {
        host.innerHTML = "";
      },
    };
  };

  window.SelenaPositioner = { mount, VP_LABELS };
})();
