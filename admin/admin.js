(() => {
  const $ = (s, r = document) => r.querySelector(s);

  const SECTIONS = [
    { id: "banner", title: "Bannerlar", blurb: "Kaydırmalı arka plan (+ opsiyonel logo)" },
    { id: "community", title: "Topluluk şeritleri", blurb: "Logo ikon + şerit arka planı" },
    { id: "featured", title: "Öne çıkanlar", blurb: "Logo + kart arka planı" },
    { id: "cells", title: "Topluluk hücreleri", blurb: "Logo + hücre arka planı" },
    { id: "top", title: "Top sponsorlar", blurb: "Logo + kart sanatı" },
    { id: "ana", title: "Ana sponsorlar", blurb: "Logo + kart sanatı" },
    { id: "gold", title: "Gold alanlar", blurb: "Logo + kart arka planı" },
    { id: "sponsor", title: "Sponsor alanları", blurb: "Logo + kart arka planı" },
  ];

  const SLOT_META = {
    banner_1: { logo: "320×120", bg: "1600×640" },
    banner_2: { logo: "320×120", bg: "1600×640" },
    banner_3: { logo: "320×120", bg: "1600×640" },
    community_1: { logo: "240×240", bg: "1600×240" },
    community_2: { logo: "240×240", bg: "1600×240" },
    feat_1: { logo: "480×160", bg: "1400×400" },
    feat_2: { logo: "480×160", bg: "1400×400" },
    feat_3: { logo: "480×160", bg: "1400×400" },
    cell_1: { logo: "400×200", bg: "600×400" },
    cell_2: { logo: "400×200", bg: "600×400" },
    cell_3: { logo: "400×200", bg: "600×400" },
    cell_4: { logo: "400×200", bg: "600×400" },
    top_1: { logo: "400×120", bg: "720×900" },
    top_2: { logo: "400×120", bg: "720×900" },
    ana_1: { logo: "400×120", bg: "720×900" },
    ana_2: { logo: "400×120", bg: "720×900" },
    ana_3: { logo: "400×120", bg: "720×900" },
    gold_1: { logo: "400×160", bg: "800×500" },
    gold_2: { logo: "400×160", bg: "800×500" },
    gold_3: { logo: "400×160", bg: "800×500" },
    gold_4: { logo: "400×160", bg: "800×500" },
    gold_5: { logo: "400×160", bg: "800×500" },
    gold_6: { logo: "400×160", bg: "800×500" },
    sponsor_1: { logo: "400×160", bg: "800×500" },
    sponsor_2: { logo: "400×160", bg: "800×500" },
    sponsor_3: { logo: "400×160", bg: "800×500" },
    sponsor_4: { logo: "400×160", bg: "800×500" },
    sponsor_5: { logo: "400×160", bg: "800×500" },
    sponsor_6: { logo: "400×160", bg: "800×500" },
    sponsor_7: { logo: "400×160", bg: "800×500" },
    sponsor_8: { logo: "400×160", bg: "800×500" },
    sponsor_9: { logo: "400×160", bg: "800×500" },
    sponsor_10: { logo: "400×160", bg: "800×500" },
  };

  const MAX_EDGE = { logo: 900, bg: 1920 };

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
  let pending = {}; // id -> { logo?: File, bg?: File }
  let pendingRemove = {}; // id -> { logo?: true, bg?: true }
  let objectUrls = {}; // `${id}:logo` / `${id}:bg`
  let activeSection = "banner";
  let toastTimer = 0;
  let supportsSplitColumns = true;

  const metaFor = (id) => SLOT_META[id] || { logo: "400×160", bg: "1200×800" };

  const toast = (msg, kind = "") => {
    toastEl.hidden = !msg;
    toastEl.textContent = msg || "";
    toastEl.className = "toast" + (kind ? " " + kind : "");
    clearTimeout(toastTimer);
    if (msg) toastTimer = setTimeout(() => (toastEl.hidden = true), 4200);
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
    if (userErr || !userData?.user) throw new Error("Oturum bulunamadı.");
    const { data, error } = await sb.from("admins").select("user_id").eq("user_id", userData.user.id).maybeSingle();
    if (error) throw error;
    if (!data) {
      await sb.auth.signOut();
      throw new Error("Bu hesap yönetici değil.");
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

  const parsePacked = (raw) => {
    const s = String(raw || "").trim();
    if (!s.startsWith("{")) return null;
    try {
      const j = JSON.parse(s);
      if (j && (j.v === 2 || "logo" in j || "bg" in j)) return j;
    } catch (_) {}
    return null;
  };

  const normalizeItem = (row) => {
    const item = { ...row };
    const packed = parsePacked(item.image_url);
    if (packed) {
      if (!item.logo_url) item.logo_url = packed.logo || null;
      if (!item.background_image_url) item.background_image_url = packed.bg || null;
    } else if (!item.logo_url && !item.background_image_url && item.image_url) {
      if (["banner", "top", "ana"].includes(item.section)) item.background_image_url = item.image_url;
      else item.logo_url = item.image_url;
    }
    return item;
  };

  const packImageUrl = (logo, bg) => JSON.stringify({ v: 2, logo: logo || null, bg: bg || null });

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
        reject(new Error("Görsel okunamadı."));
      };
      img.src = url;
    });

  const canvasToBlob = (canvas, type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality));

  const prepareImageFile = async (file, role) => {
    const okType = /^image\/(jpeg|png|webp|gif)$/i.test(file.type);
    if (!okType) throw new Error("Yalnızca JPG, PNG, WEBP veya GIF.");
    if (role === "logo" && !/^image\/(png|webp|gif)$/i.test(file.type) && !/^image\/jpeg$/i.test(file.type)) {
      throw new Error("Logo için PNG / WEBP tercih edin (şeffaflık).");
    }
    if (file.size > 12 * 1024 * 1024) throw new Error("Dosya çok büyük.");
    if (/^image\/gif$/i.test(file.type)) {
      if (file.size > 5 * 1024 * 1024) throw new Error("GIF en fazla 5 MB.");
      return file;
    }

    const img = await loadImage(file);
    const maxEdge = MAX_EDGE[role] || 1600;
    const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { alpha: true });
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    // Keep alpha for logos (png/webp). Backgrounds can be jpeg/webp.
    let outType = role === "logo" ? (/^image\/png$/i.test(file.type) ? "image/png" : "image/webp") : "image/webp";
    if (role === "logo" && /^image\/jpeg$/i.test(file.type)) outType = "image/jpeg";
    let blob = await canvasToBlob(canvas, outType, role === "logo" ? 0.92 : 0.82);
    if (!blob) blob = await canvasToBlob(canvas, "image/png");
    if (!blob) throw new Error("Görsel sıkıştırılamadı.");
    if (blob.size > 5 * 1024 * 1024) {
      blob = await canvasToBlob(canvas, role === "logo" ? "image/webp" : "image/jpeg", 0.72);
    }
    if (!blob || blob.size > 5 * 1024 * 1024) throw new Error("Sıkıştırma sonrası dosya 5 MB üzerinde.");
    const ext = blob.type.includes("png") ? "png" : blob.type.includes("webp") ? "webp" : "jpg";
    const base = (file.name.replace(/\.[^.]+$/, "") || role).slice(0, 40);
    return new File([blob], `${base}-${role}.${ext}`, { type: blob.type, lastModified: Date.now() });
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
        ${has ? `<img class="${fit}" src="${escapeAttr(src)}" alt="">` : `<div class="empty">${escapeHtml(label)}<br>${escapeHtml(size)}</div>`}
      </div>
      <p class="drop-title">${escapeHtml(label)}</p>
      <p class="drop-sub">${escapeHtml(sub)}</p>
      <p class="dims-pair">Önerilen: <strong>${escapeHtml(size)}</strong></p>
      <div class="file-hit">
        <button type="button" class="btn soft" data-pick="${role}">Dosya seç</button>
        <input type="file" accept="${role === "logo" ? "image/png,image/webp,image/jpeg,image/gif" : "image/jpeg,image/png,image/webp,image/gif"}" data-file="${role}">
      </div>
      <div class="drop-actions">
        <button type="button" class="btn ghost" data-clear-pending="${role}" ${(pending[item.id] && pending[item.id][role]) ? "" : "hidden"}>İptal</button>
        <button type="button" class="btn ghost" data-remove="${role}" ${has ? "" : "hidden"}>Kaldır</button>
      </div>
    </div>`;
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
              <h3>${escapeHtml(item.label)}</h3>
              <span class="badge ${item.is_active ? "" : "off"}">${item.is_active ? "Aktif" : "Pasif"}</span>
            </div>
            <div class="fields">
              <label>Bağlantı URL
                <input type="url" data-field="url" value="${escapeAttr(item.url || "")}" placeholder="https://">
              </label>
              <label>Başlık
                <input type="text" data-field="title" value="${escapeAttr(item.title || "")}">
              </label>
              <label>Açıklama
                <textarea data-field="subtitle" rows="2">${escapeHtml(item.subtitle || "")}</textarea>
              </label>
              <div class="img-manage">
                <h4>Görsel yönetimi</h4>
                <div class="img-grid">
                  ${dropZone(item, "logo", "Logo yükle", "Şeffaf PNG / WEBP", meta.logo)}
                  ${dropZone(item, "bg", "Arka plan yükle", "JPG / PNG / WEBP", meta.bg)}
                </div>
              </div>
              <label class="toggle">
                <input type="checkbox" data-field="is_active" ${item.is_active ? "checked" : ""}>
                Sitede göster (aktif)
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
            try {
              status.textContent = role === "logo" ? "Logo hazırlanıyor…" : "Arka plan hazırlanıyor…";
              const prepared = await prepareImageFile(file, role);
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
              status.textContent = `${role === "logo" ? "Logo" : "Arka plan"} önizlemede · ${Math.round(prepared.size / 1024)} KB`;
              toast("Önizleme hazır. Kaydetmeyi unutmayın.", "ok");
            } catch (err) {
              input.value = "";
              toast(err.message || "Görsel hazırlanamadı.", "err");
            }
          });

          card.querySelector(`[data-clear-pending="${role}"]`)?.addEventListener("click", () => {
            revoke(item.id, role);
            if (pending[item.id]) delete pending[item.id][role];
            input.value = "";
            card.querySelector(`[data-clear-pending="${role}"]`).hidden = true;
            const src = currentUrl(item, role);
            const preview = card.querySelector(`[data-preview="${role}"]`);
            const fit = role === "logo" ? "fit-contain" : "fit-cover";
            preview.innerHTML = src
              ? `<img class="${fit}" src="${escapeAttr(src)}" alt="">`
              : `<div class="empty">${role === "logo" ? "Logo" : "Arka plan"}</div>`;
            card.querySelector(`[data-remove="${role}"]`).hidden = !src;
            card.querySelector("[data-row-status]").textContent = "Yükleme iptal edildi.";
          });

          card.querySelector(`[data-remove="${role}"]`)?.addEventListener("click", () => {
            revoke(item.id, role);
            if (pending[item.id]) delete pending[item.id][role];
            pendingRemove[item.id] = pendingRemove[item.id] || {};
            pendingRemove[item.id][role] = true;
            input.value = "";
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
          const badge = card.querySelector(".badge");
          if (badge) {
            badge.textContent = on ? "Aktif" : "Pasif";
            badge.className = "badge" + (on ? "" : " off");
          }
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
      // Short cache + unique path + ?v= bust so public logo updates immediately.
      cacheControl: "60",
      upsert: true,
      contentType: file.type || "image/png",
    });
    if (error) throw error;
    const { data } = sb.storage.from("media").getPublicUrl(path);
    if (!data?.publicUrl) throw new Error("Storage public URL alınamadı.");
    // Always return a fresh URL distinct from background_image_url.
    const base = String(data.publicUrl).split("?")[0];
    return `${base}?v=${Date.now()}`;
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

    try {
      await requireAdmin(sb);
      item.url = card.querySelector('[data-field="url"]').value.trim();
      item.title = card.querySelector('[data-field="title"]').value.trim();
      item.subtitle = card.querySelector('[data-field="subtitle"]').value.trim();
      item.is_active = card.querySelector('[data-field="is_active"]').checked;

      const pend = pending[id] || {};
      const rem = pendingRemove[id] || {};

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

      // Always pack dual URLs into image_url so logo/bg stay independent even
      // before logo_url / background_image_url columns exist.
      item.image_url = packImageUrl(item.logo_url, item.background_image_url);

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

      let { error } = await sb.from("site_items").upsert(payload, { onConflict: "id" });
      if (error && supportsSplitColumns && /logo_url|background_image_url|column/i.test(error.message || "")) {
        supportsSplitColumns = false;
        delete payload.logo_url;
        delete payload.background_image_url;
        ({ error } = await sb.from("site_items").upsert(payload, { onConflict: "id" }));
        if (!error) {
          toast("Kolon migrasyonu yok; logo/arka plan image_url JSON ile ayrıldı.", "warn");
        }
      }
      if (error) throw error;

      const selectCols = supportsSplitColumns
        ? "id,logo_url,background_image_url,image_url,url,is_active,updated_at"
        : "id,image_url,url,is_active,updated_at";
      const { data: check, error: checkErr } = await sb.from("site_items").select(selectCols).eq("id", id).single();
      if (checkErr) throw checkErr;

      if (supportsSplitColumns) {
        item.logo_url = check.logo_url;
        item.background_image_url = check.background_image_url;
      }
      item.image_url = check.image_url;
      item.url = check.url;
      item.is_active = check.is_active;
      item.updated_at = check.updated_at;
      pending[id] = {};
      pendingRemove[id] = {};

      // Verify independence in UI previews
      const logoPreview = card.querySelector('[data-preview="logo"]');
      const bgPreview = card.querySelector('[data-preview="bg"]');
      logoPreview.innerHTML = item.logo_url
        ? `<img class="fit-contain" src="${escapeAttr(item.logo_url)}" alt="">`
        : `<div class="empty">Logo yok</div>`;
      bgPreview.innerHTML = item.background_image_url
        ? `<img class="fit-cover" src="${escapeAttr(item.background_image_url)}" alt="">`
        : `<div class="empty">Arka plan yok</div>`;
      card.querySelector('[data-remove="logo"]').hidden = !item.logo_url;
      card.querySelector('[data-remove="bg"]').hidden = !item.background_image_url;
      card.querySelector('[data-clear-pending="logo"]').hidden = true;
      card.querySelector('[data-clear-pending="bg"]').hidden = true;

      status.textContent = "Kaydedildi · logo ve arka plan ayrı doğrulandı.";
      toast(`“${item.label}” kaydedildi.`, "ok");
    } catch (err) {
      console.error(err);
      status.textContent = err.message || "Kayıt başarısız.";
      toast(err.message || "Kayıt başarısız.", "err");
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
    configured = Boolean(supabaseUrl && supabaseAnonKey && window.supabase);
    if (!configured) return markMissingConfig();

    const sb = ensureClient();
    const { data } = await sb.auth.getSession();
    if (data?.session) {
      try {
        await requireAdmin(sb);
        showAdmin();
        await loadItems(sb);
      } catch (err) {
        showLogin();
        loginError.hidden = false;
        loginError.textContent = err.message || "Giriş gerekli.";
      }
    } else showLogin();
  };

  $("#login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    loginError.hidden = true;
    const sb = ensureClient();
    if (!sb) return;
    const { error } = await sb.auth.signInWithPassword({
      email: $("#email").value.trim(),
      password: $("#password").value,
    });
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
      loginError.textContent = err.message || "Yönetici değil.";
    }
  });

  $("#logout-btn").addEventListener("click", async () => {
    const sb = ensureClient();
    if (sb) await sb.auth.signOut();
    items = [];
    listEl.innerHTML = "";
    catNav.innerHTML = "";
    toast("");
    showLogin();
  });

  $("#refresh-btn").addEventListener("click", async () => {
    const sb = ensureClient();
    if (!sb) return;
    try {
      await requireAdmin(sb);
      await loadItems(sb);
    } catch (err) {
      toast(err.message || "Yenilenemedi.", "err");
    }
  });

  function escapeHtml(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function escapeAttr(s) {
    return escapeHtml(s).replace(/'/g, "&#39;");
  }

  boot();
})();
