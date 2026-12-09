(() => {
  const $ = (s, r = document) => r.querySelector(s);

  const SECTIONS = [
    { id: "banner", title: "Bannerlar", blurb: "Kaydırmalı arka plan (+ opsiyonel logo)" },
    {
      id: "community",
      title: "Topluluk şeritleri",
      blurb:
        "Bağımsız kontrol: bölüm görünürlüğü, ikon, başlık, katıl butonu, bağlantı, arka plan. Buton yazısını boş kaydedin → buton kaybolur. Başlık+buton+ikon boş + arka plan var → yalnızca banner.",
    },
    { id: "featured", title: "Öne çıkanlar", blurb: "Logo + kart arka planı" },
    { id: "cells", title: "Topluluk hücreleri", blurb: "Logo + hücre arka planı" },
    { id: "top", title: "Top sponsorlar", blurb: "Logo + kart sanatı" },
    { id: "ana", title: "Ana sponsorlar", blurb: "Logo + kart sanatı" },
    { id: "gold", title: "Gold alanlar", blurb: "Logo + kart arka planı" },
    { id: "sponsor", title: "Sponsor alanları", blurb: "Logo + kart arka planı" },
  ];

  // Dimensions verified against CSS aspect ratios / placements (px).
  const SLOT_META = {
    banner_1: { logo: "320×120", bg: "1598×638", ratio: "799:319" },
    banner_2: { logo: "320×120", bg: "1598×638", ratio: "799:319" },
    banner_3: { logo: "320×120", bg: "1598×638", ratio: "799:319" },
    community_1: { logo: "240×240", bg: "1838×238", ratio: "919:119" },
    community_2: { logo: "240×240", bg: "1838×238", ratio: "919:119" },
    feat_1: { logo: "480×160", bg: "1400×400", ratio: "7:2" },
    feat_2: { logo: "480×160", bg: "1400×400", ratio: "7:2" },
    feat_3: { logo: "480×160", bg: "1400×400", ratio: "7:2" },
    cell_1: { logo: "400×200", bg: "600×400", ratio: "3:2" },
    cell_2: { logo: "400×200", bg: "600×400", ratio: "3:2" },
    cell_3: { logo: "400×200", bg: "600×400", ratio: "3:2" },
    cell_4: { logo: "400×200", bg: "600×400", ratio: "3:2" },
    top_1: { logo: "400×120", bg: "718×898", ratio: "359:449" },
    top_2: { logo: "400×120", bg: "718×898", ratio: "359:449" },
    ana_1: { logo: "400×120", bg: "718×898", ratio: "359:449" },
    ana_2: { logo: "400×120", bg: "718×898", ratio: "359:449" },
    ana_3: { logo: "400×120", bg: "718×898", ratio: "359:449" },
    gold_1: { logo: "400×160", bg: "800×500", ratio: "8:5" },
    gold_2: { logo: "400×160", bg: "800×500", ratio: "8:5" },
    gold_3: { logo: "400×160", bg: "800×500", ratio: "8:5" },
    gold_4: { logo: "400×160", bg: "800×500", ratio: "8:5" },
    gold_5: { logo: "400×160", bg: "800×500", ratio: "8:5" },
    gold_6: { logo: "400×160", bg: "800×500", ratio: "8:5" },
    sponsor_1: { logo: "400×160", bg: "800×500", ratio: "8:5" },
    sponsor_2: { logo: "400×160", bg: "800×500", ratio: "8:5" },
    sponsor_3: { logo: "400×160", bg: "800×500", ratio: "8:5" },
    sponsor_4: { logo: "400×160", bg: "800×500", ratio: "8:5" },
    sponsor_5: { logo: "400×160", bg: "800×500", ratio: "8:5" },
    sponsor_6: { logo: "400×160", bg: "800×500", ratio: "8:5" },
    sponsor_7: { logo: "400×160", bg: "800×500", ratio: "8:5" },
    sponsor_8: { logo: "400×160", bg: "800×500", ratio: "8:5" },
    sponsor_9: { logo: "400×160", bg: "800×500", ratio: "8:5" },
    sponsor_10: { logo: "400×160", bg: "800×500", ratio: "8:5" },
  };

  const MAX_EDGE = { logo: 900, bg: 1920 };
  const MAX_BYTES = { logo: 8 * 1024 * 1024, bg: 12 * 1024 * 1024, gif: 5 * 1024 * 1024 };
  const MIN_EDGE = { logo: 32, bg: 64 };
  const ALLOWED = ["image/jpeg", "image/png", "image/webp", "image/gif"];

  const loginView = $("#login-view");
  const adminView = $("#admin-view");
  const listEl = $("#list");
  const catNav = $("#cat-nav");
  const toastEl = $("#toast");
  const loginError = $("#login-error");
  const configHint = $("#config-hint");

  let supabaseUrl = "";
  let supabaseAnonKey = "";
  let configured = false;
  let client = null;
  let items = [];
  let pending = {};
  let pendingRemove = {};
  let objectUrls = {};
  let activeSection = "banner";
  let toastTimer = 0;
  let supportsSplitColumns = true;
  let supportsOccupancyColumn = true;
  let supportsButtonTextColumn = true;

  const metaFor = (id) => SLOT_META[id] || { logo: "400×160", bg: "1200×800", ratio: "—" };

  const toast = (msg, kind = "") => {
    toastEl.hidden = !msg;
    toastEl.textContent = msg || "";
    toastEl.className = "toast" + (kind ? " " + kind : "");
    clearTimeout(toastTimer);
    if (msg) toastTimer = setTimeout(() => (toastEl.hidden = true), 5200);
  };

  const showLogin = () => {
    loginView.hidden = false;
    adminView.hidden = true;
  };
  const showAdmin = () => {
    loginView.hidden = true;
    adminView.hidden = false;
  };

  const ensureClient = () => {
    if (!configured || !window.supabase) return null;
    if (!client) {
      client = window.supabase.createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: true, autoRefreshToken: true },
      });
    }
    return client;
  };

  const requireAdmin = async (sb) => {
    const { data: userData, error: userErr } = await sb.auth.getUser();
    if (userErr || !userData?.user) throw new Error("Oturum bulunamadı. Lütfen yeniden giriş yapın.");
    const { data, error } = await sb.from("admins").select("user_id").eq("user_id", userData.user.id).maybeSingle();
    if (error) throw error;
    if (!data) {
      await sb.auth.signOut();
      throw new Error("Bu hesap yönetici değil. Yalnızca admins tablosundaki kullanıcılar kaydedebilir.");
    }
    return userData.user;
  };

  const keyOf = (id, role) => `${id}:${role}`;
  const revoke = (id, role) => {
    const k = keyOf(id, role);
    if (objectUrls[k]) {
      URL.revokeObjectURL(objectUrls[k]);
      delete objectUrls[k];
    }
  };

  const escapeHtml = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  const escapeAttr = (s) => escapeHtml(s).replace(/'/g, "&#39;");

  const parsePacked = (raw) => {
    const s = String(raw || "").trim();
    if (!s.startsWith("{")) return null;
    try {
      const j = JSON.parse(s);
      if (j && (j.v === 2 || "logo" in j || "bg" in j || "btn" in j || "occupied" in j)) return j;
    } catch (_) {}
    return null;
  };

  const normalizeItem = (row) => {
    const item = { ...row };
    const packed = parsePacked(item.image_url);
    if (packed) {
      if (!item.logo_url) item.logo_url = packed.logo || null;
      if (!item.background_image_url) item.background_image_url = packed.bg || null;
      if (typeof item.is_occupied !== "boolean" && typeof packed.occupied === "boolean") {
        item.is_occupied = packed.occupied;
      }
      if (typeof item.button_text !== "string" && typeof packed.btn === "string") {
        item.button_text = packed.btn;
      }
    } else if (!item.logo_url && !item.background_image_url && item.image_url) {
      if (["banner", "top", "ana"].includes(item.section)) item.background_image_url = item.image_url;
      else item.logo_url = item.image_url;
    }
    if (typeof item.is_occupied !== "boolean") {
      // Sensible defaults for known sold placements until admin sets the flag.
      item.is_occupied = ["banner_1", "feat_1", "top_1", "gold_1"].includes(item.id);
    }
    if (typeof item.button_text !== "string") item.button_text = null;
    return item;
  };

  const packImageUrl = (logo, bg, occupied, buttonText) =>
    JSON.stringify({
      v: 2,
      logo: logo || null,
      bg: bg || null,
      occupied: Boolean(occupied),
      // Preserve empty string (hide button). null = default "Dolu".
      btn: typeof buttonText === "string" ? buttonText : null,
    });

  const currentUrl = (item, role) => {
    const rem = pendingRemove[item.id] || {};
    if (rem[role]) return "";
    const k = keyOf(item.id, role);
    if (objectUrls[k]) return objectUrls[k];
    return role === "logo" ? item.logo_url || "" : item.background_image_url || "";
  };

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
        reject(
          new Error(
            `Görsel okunamadı. Dosya bozuk olabilir veya desteklenmeyen bir biçimdir (${file.type || "bilinmeyen tip"}).`
          )
        );
      };
      img.src = url;
    });

  const canvasToBlob = (canvas, type, quality) =>
    new Promise((resolve) => canvas.toBlob(resolve, type, quality));

  const formatBytes = (n) => {
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  };

  const prepareImageFile = async (file, role, meta) => {
    const roleLabel = role === "logo" ? "logo" : "arka plan";
    const suggested = role === "logo" ? meta.logo : meta.bg;

    if (!file) {
      throw new Error(`Dosya seçilmedi. ${roleLabel} için bir görsel seçin.`);
    }

    const type = String(file.type || "").toLowerCase();
    if (!ALLOWED.includes(type)) {
      throw new Error(
        `Desteklenmeyen dosya biçimi: “${type || file.name.split(".").pop() || "bilinmiyor"}”. ` +
          `${roleLabel} için yalnızca JPG, PNG, WEBP veya GIF yükleyin. Önerilen boyut: ${suggested} px.`
      );
    }

    const maxBytes = type === "image/gif" ? MAX_BYTES.gif : MAX_BYTES[role] || MAX_BYTES.bg;
    if (file.size > maxBytes) {
      throw new Error(
        `Dosya çok büyük (${formatBytes(file.size)}). ` +
          `${roleLabel.toUpperCase()} için üst sınır ${formatBytes(maxBytes)}. ` +
          `Önerilen piksel boyutu: ${suggested}. Lütfen daha küçük bir dosya seçin veya sıkıştırın.`
      );
    }

    // Animated GIF: keep as-is (no canvas re-encode) to preserve frames.
    if (type === "image/gif") {
      return file;
    }

    let img;
    try {
      img = await loadImage(file);
    } catch (err) {
      throw err;
    }

    const minEdge = MIN_EDGE[role] || 32;
    if (img.width < minEdge || img.height < minEdge) {
      throw new Error(
        `Görsel çok küçük (${img.width}×${img.height} px). ` +
          `${roleLabel} için en az ${minEdge}×${minEdge} px gerekir. Önerilen: ${suggested} px.`
      );
    }

    const maxEdge = MAX_EDGE[role] || 1600;
    const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const resized = scale < 1;

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { alpha: true });
    // Preserve transparency — never fill with an opaque color before draw.
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    let outType =
      role === "logo"
        ? type === "image/png"
          ? "image/png"
          : type === "image/jpeg"
            ? "image/jpeg"
            : "image/webp"
        : type === "image/png"
          ? "image/png"
          : "image/webp";

    let blob = await canvasToBlob(canvas, outType, role === "logo" ? 0.92 : 0.84);
    if (!blob) blob = await canvasToBlob(canvas, "image/png");
    if (!blob) {
      throw new Error(
        `Görsel işlenemedi (${img.width}×${img.height}). Tarayıcı bu biçimi dönüştüremedi. PNG deneyin.`
      );
    }

    if (blob.size > 5 * 1024 * 1024) {
      const fallbackType = role === "logo" && type === "image/png" ? "image/webp" : role === "logo" ? "image/webp" : "image/jpeg";
      const smaller = await canvasToBlob(canvas, fallbackType, 0.72);
      if (smaller && smaller.size < blob.size) {
        blob = smaller;
        outType = fallbackType;
      }
    }

    if (blob.size > 5 * 1024 * 1024) {
      throw new Error(
        `Sıkıştırma sonrası dosya hâlâ çok büyük (${formatBytes(blob.size)}, limit 5 MB). ` +
          `Daha düşük çözünürlüklü bir ${roleLabel} kullanın. Önerilen: ${suggested} px.`
      );
    }

    const ext = outType.includes("png") ? "png" : outType.includes("webp") ? "webp" : "jpg";
    const base = (file.name.replace(/\.[^.]+$/, "") || role).slice(0, 40);
    const prepared = new File([blob], `${base}-${role}.${ext}`, { type: outType, lastModified: Date.now() });
    prepared.__meta = {
      width,
      height,
      originalWidth: img.width,
      originalHeight: img.height,
      resized,
      suggested,
      role,
    };
    return prepared;
  };

  // Expose for automated verification / debugging (no secrets).
  window.__SELENA_ADMIN_TEST__ = {
    prepareImageFile,
    SLOT_META,
    ALLOWED,
    packImageUrl,
    normalizeItem,
  };

  const renderNav = () => {
    catNav.innerHTML = "";
    SECTIONS.forEach((sec) => {
      const count = items.filter((i) => i.section === sec.id).length;
      if (!count) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = `${sec.title} (${count})`;
      btn.className = sec.id === activeSection ? "active" : "";
      btn.addEventListener("click", () => {
        activeSection = sec.id;
        renderNav();
        renderList();
        document.getElementById(`sec-${sec.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      catNav.appendChild(btn);
    });
  };

  const dropZone = (item, role, label, sub, size) => {
    const src = currentUrl(item, role);
    const fit = role === "logo" ? "fit-contain" : "fit-cover";
    const has = Boolean(src);
    return `<div class="drop" data-role="${role}">
      <div class="drop-preview" data-preview="${role}">
        ${has ? `<img class="${fit}" src="${escapeAttr(src)}" alt="">` : `<div class="empty">${escapeHtml(label)}<br><strong>${escapeHtml(size)} px</strong></div>`}
      </div>
      <p class="drop-title">${escapeHtml(label)}</p>
      <p class="drop-sub">${escapeHtml(sub)}</p>
      <p class="dims-pair">Önerilen: <strong>${escapeHtml(size)} px</strong>${metaFor(item.id).ratio ? ` · oran <strong>${escapeHtml(metaFor(item.id).ratio)}</strong>` : ""}</p>
      <p class="dims-hint">JPG · PNG · WEBP · GIF · büyük görseller orantılı küçültülür (bozulmadan) · PNG şeffaflığı korunur · uyumsuz boyutta uyarı gösterilir</p>
      <div class="file-hit">
        <button type="button" class="btn soft" data-pick="${role}">Dosya seç</button>
        <input type="file" accept="image/png,image/webp,image/jpeg,image/gif" data-file="${role}">
      </div>
      <div class="drop-actions">
        <button type="button" class="btn ghost" data-clear-pending="${role}" ${(pending[item.id] && pending[item.id][role]) ? "" : "hidden"}>İptal</button>
        <button type="button" class="btn ghost" data-remove="${role}" ${has ? "" : "hidden"}>Kaldır</button>
      </div>
      <p class="role-error" data-role-error="${role}" hidden></p>
    </div>`;
  };

  const setRoleError = (card, role, msg) => {
    const el = card.querySelector(`[data-role-error="${role}"]`);
    if (!el) return;
    if (msg) {
      el.hidden = false;
      el.textContent = msg;
    } else {
      el.hidden = true;
      el.textContent = "";
    }
  };

  const renderList = () => {
    listEl.innerHTML = "";
    SECTIONS.forEach((sec) => {
      const group = items.filter((i) => i.section === sec.id);
      if (!group.length) return;
      const wrap = document.createElement("section");
      wrap.className = "section";
      wrap.id = `sec-${sec.id}`;
      wrap.innerHTML = `<div class="section-head"><h2>${escapeHtml(sec.title)}</h2><p>${escapeHtml(sec.blurb)}</p></div>`;

      group.forEach((item) => {
        const meta = metaFor(item.id);
        const card = document.createElement("article");
        card.className = "card";
        card.dataset.id = item.id;
        card.innerHTML = `
          <div class="meta">
            <div class="title-row">
              <h3>${escapeHtml(item.label || item.id)}</h3>
              <span class="badge ${item.is_active ? "" : "off"}" data-badge-active>${item.is_active ? "Aktif" : "Pasif"}</span>
              <span class="badge ${item.is_occupied ? "occ" : "free"}" data-badge-occ>${item.is_occupied ? "Dolu" : "Müsait"}</span>
            </div>
            <p class="slot-id">Yerleşim: <code>${escapeHtml(item.id)}</code> · Logo <strong>${escapeHtml(meta.logo)}</strong> · Arka plan <strong>${escapeHtml(meta.bg)}</strong></p>
            <div class="fields">
              <label>Bağlantı URL
                <input type="url" data-field="url" value="${escapeAttr(item.url || "")}" placeholder="https:// · boş = tıklanamaz">
              </label>
              <label>Başlık
                <input type="text" data-field="title" value="${escapeAttr(item.title ?? "")}" placeholder="Boş kaydedilirse sitede tamamen gizlenir">
              </label>
              <label>${item.section === "community" ? "Eski CTA / açıklama (yedek)" : "Açıklama / CTA metni"}
                <textarea data-field="subtitle" rows="2" placeholder="Boş kaydedilirse sitede gizlenir">${escapeHtml(item.subtitle ?? "")}</textarea>
              </label>
              <label>${item.section === "community" ? "Katıl butonu yazısı" : "Buton Yazısı"}
                <input type="text" data-field="button_text" data-null-default="${typeof item.button_text === "string" ? "0" : "1"}" value="${escapeAttr(typeof item.button_text === "string" ? item.button_text : "")}" placeholder="${item.section === "community" ? "Özel metin yazın veya alanı silip kaydederek butonu gizleyin (varsayılan: eski CTA)" : "Özel metin · alanı silip kaydedince gizlenir · dokunulmazsa varsayılan Dolu/Yerini al"}" maxlength="48" autocomplete="off">
              </label>
              <p class="field-hint">${
                item.section === "community"
                  ? "Topluluk: boş başlık gizlenir. Katıl butonu yazısını bilerek boş kaydederseniz buton kaybolur (eski CTA metni kalsa bile). İkon+başlık+buton yok ve arka plan varsa yalnızca banner gösterilir. URL varsa banner tıklanabilir kalır."
                  : "Boş başlık/açıklama/buton kaydı sitedeki metni siler (geri yüklenmez). Buton yazısı doluluk durumundan ve müsait sayaçlarından bağımsızdır."
              }</p>
              <div class="img-manage">
                <h4>Görsel yönetimi (logo ve arka plan ayrıdır)</h4>
                <div class="img-grid">
                  ${dropZone(item, "logo", "Logo yükle", `Şeffaf PNG / WEBP · ${meta.logo} px`, meta.logo)}
                  ${dropZone(item, "bg", "Arka plan yükle", `Kaplama görseli · ${meta.bg} px`, meta.bg)}
                </div>
              </div>
              <label class="toggle">
                <input type="checkbox" data-field="is_occupied" ${item.is_occupied ? "checked" : ""}>
                Dolu / işgal edilmiş — “Yerini al” gizlenir (aktif/pasiften ve buton yazısından bağımsız)
              </label>
              <label class="toggle">
                <input type="checkbox" data-field="is_active" ${item.is_active ? "checked" : ""}>
                Sitede göster (aktif) — pasif kart tamamen gizlenir
              </label>
            </div>
            <div class="card-actions">
              <button type="button" class="btn" data-save>Bu öğeyi kaydet</button>
            </div>
            <p class="hint" data-row-status></p>
          </div>
        `;

        const bindRole = (role) => {
          const input = card.querySelector(`[data-file="${role}"]`);
          const pick = card.querySelector(`[data-pick="${role}"]`);
          pick?.addEventListener("click", () => input?.click());
          input?.addEventListener("change", async () => {
            const file = input.files?.[0];
            if (!file) return;
            const status = card.querySelector("[data-row-status]");
            setRoleError(card, role, "");
            try {
              status.textContent = role === "logo" ? "Logo hazırlanıyor…" : "Arka plan hazırlanıyor…";
              const prepared = await prepareImageFile(file, role, meta);
              revoke(item.id, role);
              pending[item.id] = pending[item.id] || {};
              pending[item.id][role] = prepared;
              pendingRemove[item.id] = pendingRemove[item.id] || {};
              delete pendingRemove[item.id][role];
              objectUrls[keyOf(item.id, role)] = URL.createObjectURL(prepared);
              const preview = card.querySelector(`[data-preview="${role}"]`);
              const fit = role === "logo" ? "fit-contain" : "fit-cover";
              preview.innerHTML = `<img class="${fit}" src="${escapeAttr(objectUrls[keyOf(item.id, role)])}" alt="">`;
              card.querySelector(`[data-clear-pending="${role}"]`).hidden = false;
              card.querySelector(`[data-remove="${role}"]`).hidden = false;
              const info = prepared.__meta;
              const want = (role === "logo" ? meta.logo : meta.bg).split("×").map((n) => parseInt(n, 10));
              let dimWarn = "";
              if (info && want.length === 2 && want[0] && want[1]) {
                const dw = Math.abs(info.originalWidth - want[0]);
                const dh = Math.abs(info.originalHeight - want[1]);
                if (dw > 40 || dh > 40) {
                  dimWarn = ` · UYARI: yüklenen ${info.originalWidth}×${info.originalHeight}, önerilen ${want[0]}×${want[1]}`;
                  toast(
                    `Boyut uyarısı: ${info.originalWidth}×${info.originalHeight} px yüklendi; önerilen ${want[0]}×${want[1]} px.`,
                    "warn"
                  );
                }
              }
              const resizeNote = info?.resized
                ? ` · ${info.originalWidth}×${info.originalHeight} → ${info.width}×${info.height} (orantılı küçültüldü)`
                : info
                  ? ` · ${info.width}×${info.height}`
                  : "";
              status.textContent = `${role === "logo" ? "Logo" : "Arka plan"} önizlemede · ${formatBytes(prepared.size)}${resizeNote}${dimWarn}. Kaydetmeyi unutmayın.`;
              if (!dimWarn) toast("Önizleme hazır. Kaydetmeden sitede görünmez.", "ok");
            } catch (err) {
              input.value = "";
              const msg = err.message || "Görsel hazırlanamadı.";
              setRoleError(card, role, msg);
              status.textContent = msg;
              toast(msg, "err");
            }
          });

          card.querySelector(`[data-clear-pending="${role}"]`)?.addEventListener("click", () => {
            revoke(item.id, role);
            if (pending[item.id]) delete pending[item.id][role];
            input.value = "";
            setRoleError(card, role, "");
            card.querySelector(`[data-clear-pending="${role}"]`).hidden = true;
            const src = currentUrl(item, role);
            const preview = card.querySelector(`[data-preview="${role}"]`);
            const fit = role === "logo" ? "fit-contain" : "fit-cover";
            preview.innerHTML = src
              ? `<img class="${fit}" src="${escapeAttr(src)}" alt="">`
              : `<div class="empty">${role === "logo" ? "Logo" : "Arka plan"}<br><strong>${role === "logo" ? meta.logo : meta.bg} px</strong></div>`;
            card.querySelector(`[data-remove="${role}"]`).hidden = !src;
            card.querySelector("[data-row-status]").textContent = "Yükleme iptal edildi.";
          });

          card.querySelector(`[data-remove="${role}"]`)?.addEventListener("click", () => {
            revoke(item.id, role);
            if (pending[item.id]) delete pending[item.id][role];
            pendingRemove[item.id] = pendingRemove[item.id] || {};
            pendingRemove[item.id][role] = true;
            input.value = "";
            setRoleError(card, role, "");
            card.querySelector(`[data-clear-pending="${role}"]`).hidden = true;
            card.querySelector(`[data-preview="${role}"]`).innerHTML = `<div class="empty">Kaldırılacak</div>`;
            card.querySelector(`[data-remove="${role}"]`).hidden = true;
            card.querySelector("[data-row-status]").textContent =
              role === "logo" ? "Logo kaldırılacak — kaydedin." : "Arka plan kaldırılacak — kaydedin.";
            toast("Kaldırma bekliyor. Kaydedin.", "warn");
          });
        };

        bindRole("logo");
        bindRole("bg");

        card.querySelector("[data-field=is_active]")?.addEventListener("change", (e) => {
          const on = e.target.checked;
          const badge = card.querySelector("[data-badge-active]");
          if (badge) {
            badge.textContent = on ? "Aktif" : "Pasif";
            badge.className = "badge" + (on ? "" : " off");
          }
        });

        card.querySelector("[data-field=is_occupied]")?.addEventListener("change", (e) => {
          const on = e.target.checked;
          const badge = card.querySelector("[data-badge-occ]");
          if (badge) {
            badge.textContent = on ? "Dolu" : "Müsait";
            badge.className = "badge " + (on ? "occ" : "free");
          }
        });

        const btnTextInput = card.querySelector('[data-field="button_text"]');
        btnTextInput?.addEventListener("input", () => {
          btnTextInput.dataset.nullDefault = "0";
        });

        card.querySelector("[data-save]")?.addEventListener("click", () => saveItem(item.id, card));
        wrap.appendChild(card);
      });
      listEl.appendChild(wrap);
    });
  };

  const uploadFile = async (sb, itemId, role, file) => {
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
    const path = `${itemId}/${role}-${Date.now()}.${ext}`;
    const { error } = await sb.storage.from("media").upload(path, file, {
      cacheControl: "60",
      upsert: true,
      contentType: file.type || "image/png",
    });
    if (error) {
      throw new Error(
        `Depolama yüklemesi başarısız (${role}): ${error.message || "bilinmeyen hata"}. Kayıt tamamlanmadı.`
      );
    }
    const { data } = sb.storage.from("media").getPublicUrl(path);
    if (!data?.publicUrl) throw new Error("Storage public URL alınamadı. Kayıt tamamlanmadı.");
    const base = String(data.publicUrl).split("?")[0];
    const publicUrl = `${base}?v=${Date.now()}`;

    // Verify the object is actually reachable before claiming success.
    try {
      const head = await fetch(base, { method: "HEAD", cache: "no-store" });
      if (!head.ok) {
        throw new Error(`Yüklenen dosya doğrulanamadı (HTTP ${head.status}). Kayıt tamamlanmadı.`);
      }
    } catch (err) {
      if (/doğrulanamadı|Kayıt tamamlanmadı/.test(err.message || "")) throw err;
      // Some hosts block HEAD; try GET range
      const get = await fetch(base, { method: "GET", cache: "no-store", headers: { Range: "bytes=0-0" } });
      if (!get.ok && get.status !== 206) {
        throw new Error(`Yüklenen dosyaya erişilemiyor (HTTP ${get.status}). Kayıt tamamlanmadı.`);
      }
    }
    return publicUrl;
  };

  const saveItem = async (id, card) => {
    const sb = ensureClient();
    if (!sb) return;
    const item = items.find((x) => x.id === id);
    if (!item || !card) return;
    const btn = card.querySelector("[data-save]");
    const status = card.querySelector("[data-row-status]");
    btn.disabled = true;
    status.textContent = "Kaydediliyor…";
    let savedOk = false;

    const prevLogo = item.logo_url;
    const prevBg = item.background_image_url;

    try {
      await requireAdmin(sb);
      item.url = card.querySelector('[data-field="url"]').value.trim();
      item.title = card.querySelector('[data-field="title"]').value.trim();
      item.subtitle = card.querySelector('[data-field="subtitle"]').value.trim();
      item.is_active = card.querySelector('[data-field="is_active"]').checked;
      item.is_occupied = card.querySelector('[data-field="is_occupied"]').checked;
      // null = system default label; "" = intentionally hide; string = custom.
      // Empty input only becomes "" after the admin touches the field (data-null-default=0).
      const btnTextEl = card.querySelector('[data-field="button_text"]');
      const btnRaw = btnTextEl ? btnTextEl.value : "";
      if (btnTextEl?.dataset.nullDefault === "1" && btnRaw === "") {
        item.button_text = null;
      } else {
        item.button_text = btnRaw;
      }

      const pend = pending[id] || {};
      const rem = pendingRemove[id] || {};
      const touchedLogo = Boolean(pend.logo || rem.logo);
      const touchedBg = Boolean(pend.bg || rem.bg);

      // Upload independently — saving logo must not clear background and vice versa.
      if (pend.logo) {
        item.logo_url = await uploadFile(sb, id, "logo", pend.logo);
        revoke(id, "logo");
        delete pend.logo;
        delete rem.logo;
      } else if (rem.logo) {
        item.logo_url = null;
        delete rem.logo;
      }

      if (pend.bg) {
        item.background_image_url = await uploadFile(sb, id, "bg", pend.bg);
        revoke(id, "bg");
        delete pend.bg;
        delete rem.bg;
      } else if (rem.bg) {
        item.background_image_url = null;
        delete rem.bg;
      }

      item.image_url = packImageUrl(
        item.logo_url,
        item.background_image_url,
        item.is_occupied,
        item.button_text
      );

      const payload = {
        id: item.id,
        section: item.section,
        label: item.label,
        title: item.title || null,
        subtitle: item.subtitle || null,
        url: item.url || null,
        image_url: item.image_url,
        is_active: Boolean(item.is_active),
        sort_order: item.sort_order,
        updated_at: new Date().toISOString(),
      };

      if (supportsSplitColumns) {
        payload.logo_url = item.logo_url || null;
        payload.background_image_url = item.background_image_url || null;
      }
      if (supportsOccupancyColumn) {
        payload.is_occupied = Boolean(item.is_occupied);
      }
      if (supportsButtonTextColumn) {
        payload.button_text = typeof item.button_text === "string" ? item.button_text : null;
      }

      let { error } = await sb.from("site_items").upsert(payload, { onConflict: "id" });
      if (error && supportsButtonTextColumn && /button_text|column/i.test(error.message || "")) {
        supportsButtonTextColumn = false;
        delete payload.button_text;
        ({ error } = await sb.from("site_items").upsert(payload, { onConflict: "id" }));
        if (!error) {
          toast("button_text kolonu yok; buton yazısı image_url JSON ile kaydedildi. migration_button_text.sql çalıştırın.", "warn");
        }
      }
      if (error && supportsOccupancyColumn && /is_occupied|column/i.test(error.message || "")) {
        supportsOccupancyColumn = false;
        delete payload.is_occupied;
        ({ error } = await sb.from("site_items").upsert(payload, { onConflict: "id" }));
        if (!error) {
          toast("is_occupied kolonu yok; doluluk image_url JSON ile kaydedildi. migration_occupancy.sql çalıştırın.", "warn");
        }
      }
      if (error && supportsSplitColumns && /logo_url|background_image_url|column/i.test(error.message || "")) {
        supportsSplitColumns = false;
        delete payload.logo_url;
        delete payload.background_image_url;
        ({ error } = await sb.from("site_items").upsert(payload, { onConflict: "id" }));
        if (!error) {
          toast("Kolon migrasyonu yok; logo/arka plan image_url JSON ile ayrıldı.", "warn");
        }
      }
      if (error) throw new Error(`Veritabanı kaydı başarısız: ${error.message}`);

      let selectCols = "id,image_url,url,is_active,updated_at";
      if (supportsSplitColumns) selectCols = "id,logo_url,background_image_url,image_url,url,is_active,updated_at";
      if (supportsOccupancyColumn) selectCols += ",is_occupied";
      if (supportsButtonTextColumn) selectCols += ",button_text";
      const { data: check, error: checkErr } = await sb.from("site_items").select(selectCols).eq("id", id).single();
      if (checkErr) throw new Error(`Kayıt doğrulanamadı: ${checkErr.message}`);

      // Independence check: untouched field must survive unchanged.
      if (supportsSplitColumns) {
        if (!touchedLogo && (check.logo_url || null) !== (prevLogo || null)) {
          throw new Error("Logo alanı dokunulmadan değişti — kayıt reddedildi.");
        }
        if (!touchedBg && (check.background_image_url || null) !== (prevBg || null)) {
          throw new Error("Arka plan alanı dokunulmadan değişti — kayıt reddedildi.");
        }
        if (touchedLogo && (check.logo_url || null) !== (item.logo_url || null)) {
          throw new Error("logo_url veritabanına yazılamadı.");
        }
        if (touchedBg && (check.background_image_url || null) !== (item.background_image_url || null)) {
          throw new Error("background_image_url veritabanına yazılamadı.");
        }
        item.logo_url = check.logo_url;
        item.background_image_url = check.background_image_url;
      }
      item.image_url = check.image_url;
      item.url = check.url;
      item.is_active = check.is_active;
      if (supportsOccupancyColumn && typeof check.is_occupied === "boolean") {
        item.is_occupied = check.is_occupied;
      } else {
        const packedCheck = parsePacked(check.image_url);
        if (packedCheck && typeof packedCheck.occupied === "boolean") item.is_occupied = packedCheck.occupied;
      }
      if (supportsButtonTextColumn && typeof check.button_text === "string") {
        item.button_text = check.button_text;
      } else {
        const packedCheck = parsePacked(check.image_url);
        if (packedCheck && typeof packedCheck.btn === "string") item.button_text = packedCheck.btn;
      }
      const btnInput = card.querySelector('[data-field="button_text"]');
      if (btnInput) {
        btnInput.value = typeof item.button_text === "string" ? item.button_text : "";
        btnInput.dataset.nullDefault = typeof item.button_text === "string" ? "0" : "1";
      }
      const titleInput = card.querySelector('[data-field="title"]');
      const subInput = card.querySelector('[data-field="subtitle"]');
      if (titleInput) titleInput.value = item.title ?? "";
      if (subInput) subInput.value = item.subtitle ?? "";
      item.updated_at = check.updated_at;
      pending[id] = {};
      pendingRemove[id] = {};

      const logoPreview = card.querySelector('[data-preview="logo"]');
      const bgPreview = card.querySelector('[data-preview="bg"]');
      logoPreview.innerHTML = item.logo_url
        ? `<img class="fit-contain" src="${escapeAttr(item.logo_url)}" alt="">`
        : `<div class="empty">Logo yok<br><strong>${metaFor(id).logo} px</strong></div>`;
      bgPreview.innerHTML = item.background_image_url
        ? `<img class="fit-cover" src="${escapeAttr(item.background_image_url)}" alt="">`
        : `<div class="empty">Arka plan yok<br><strong>${metaFor(id).bg} px</strong></div>`;
      card.querySelector('[data-remove="logo"]').hidden = !item.logo_url;
      card.querySelector('[data-remove="bg"]').hidden = !item.background_image_url;
      card.querySelector('[data-clear-pending="logo"]').hidden = true;
      card.querySelector('[data-clear-pending="bg"]').hidden = true;
      setRoleError(card, "logo", "");
      setRoleError(card, "bg", "");

      savedOk = true;
      const occBadge = card.querySelector("[data-badge-occ]");
      if (occBadge) {
        occBadge.textContent = item.is_occupied ? "Dolu" : "Müsait";
        occBadge.className = "badge " + (item.is_occupied ? "occ" : "free");
      }
      const btnLabel =
        typeof item.button_text === "string" && item.button_text.trim() === ""
          ? "buton gizli"
          : `buton “${item.button_text ?? "Dolu"}”`;
      status.textContent = item.is_occupied
        ? `Kaydedildi · Dolu · ${btnLabel} · logo/arka plan bağımsız.`
        : `Kaydedildi · Müsait (Yerini al) · ${btnLabel} · logo/arka plan bağımsız.`;
      toast(`“${item.label || item.id}” kaydedildi.`, "ok");
    } catch (err) {
      console.error(err);
      // Roll back in-memory URLs if DB/storage failed mid-way
      if (!savedOk) {
        item.logo_url = prevLogo;
        item.background_image_url = prevBg;
      }
      const msg = err.message || "Kayıt başarısız.";
      status.textContent = msg;
      toast(msg, "err");
    } finally {
      btn.disabled = false;
    }
  };

  const loadItems = async (sb) => {
    let data, error;
    ({ data, error } = await sb.from("site_items").select("*").order("sort_order", { ascending: true }));
    if (error) throw error;
    if (data?.[0] && !("logo_url" in data[0]) && !("background_image_url" in data[0])) {
      supportsSplitColumns = false;
    } else {
      supportsSplitColumns = true;
    }
    supportsOccupancyColumn = Boolean(data?.[0] && "is_occupied" in data[0]);
    supportsButtonTextColumn = Boolean(data?.[0] && "button_text" in data[0]);
    Object.keys(objectUrls).forEach((k) => {
      URL.revokeObjectURL(objectUrls[k]);
      delete objectUrls[k];
    });
    pending = {};
    pendingRemove = {};
    items = (data || []).map(normalizeItem);
    if (!SECTIONS.some((s) => s.id === activeSection && items.some((i) => i.section === s.id))) {
      activeSection = SECTIONS.find((s) => items.some((i) => i.section === s.id))?.id || "banner";
    }
    renderNav();
    renderList();
    toast(
      supportsSplitColumns
        ? `${items.length} içerik · logo/arka plan ayrı.`
        : `${items.length} içerik · migration_logo_background.sql gerekli.`,
      supportsSplitColumns ? "ok" : "warn"
    );
  };

  const markMissingConfig = () => {
    showLogin();
    configHint.hidden = false;
    loginError.hidden = false;
    loginError.textContent = "Supabase yapılandırması eksik.";
    $("#login-form").querySelectorAll("input,button").forEach((el) => (el.disabled = true));
  };

  const boot = async () => {
    const cfg =
      typeof window.selenaLoadSupabaseConfig === "function"
        ? await window.selenaLoadSupabaseConfig()
        : window.__SELENA_ENV__ || {};
    supabaseUrl = String(cfg.supabaseUrl || "").trim();
    supabaseAnonKey = String(cfg.supabaseAnonKey || "").trim();
    configured = Boolean(supabaseUrl && supabaseAnonKey);
    if (!configured) {
      markMissingConfig();
      return;
    }
    configHint.hidden = true;
    const sb = ensureClient();
    if (!sb) {
      markMissingConfig();
      return;
    }

    $("#login-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      loginError.hidden = true;
      const email = $("#email").value.trim();
      const password = $("#password").value;
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) {
        loginError.hidden = false;
        loginError.textContent = "Giriş başarısız. Bilgileri kontrol edin.";
        return;
      }
      try {
        await requireAdmin(sb);
        showAdmin();
        await loadItems(sb);
      } catch (err) {
        loginError.hidden = false;
        loginError.textContent = err.message || "Giriş başarısız.";
        showLogin();
      }
    });

    $("#logout-btn")?.addEventListener("click", async () => {
      await sb.auth.signOut();
      showLogin();
    });

    const { data } = await sb.auth.getSession();
    if (data?.session) {
      try {
        await requireAdmin(sb);
        showAdmin();
        await loadItems(sb);
      } catch (_) {
        showLogin();
      }
    } else {
      showLogin();
    }
  };

  boot();
})();
