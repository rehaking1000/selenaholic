(() => {
  const $ = (s, r = document) => r.querySelector(s);

  const SECTIONS = [
    { id: "banner", title: "Bannerlar", blurb: "Üst kaydırmalı görseller" },
    { id: "community", title: "Topluluk şeritleri", blurb: "Duyuru barları + görsel" },
    { id: "featured", title: "Öne çıkanlar", blurb: "Exclusive ve vitrin satırları" },
    { id: "cells", title: "Topluluk hücreleri", blurb: "Küçük logo kartları" },
    { id: "top", title: "Top sponsorlar", blurb: "Geniş yatay kartlar" },
    { id: "ana", title: "Ana sponsorlar", blurb: "Ana vitrin kartları" },
    { id: "gold", title: "Gold alanlar", blurb: "Gold grid logoları" },
    { id: "sponsor", title: "Sponsor alanları", blurb: "Alt sponsor grid" },
  ];

  // Every editable placement supports image upload/replace/remove.
  const SLOT_META = {
    banner_1: { size: "1600×640", tip: "Carousel banner · object-fit: cover" },
    banner_2: { size: "1600×640", tip: "Carousel banner · object-fit: cover" },
    banner_3: { size: "1600×640", tip: "Carousel banner · object-fit: cover" },
    community_1: { size: "240×240", tip: "Topluluk şeridi ikon/görsel · cover" },
    community_2: { size: "240×240", tip: "Topluluk şeridi ikon/görsel · cover" },
    feat_1: { size: "480×160", tip: "Exclusive logo · contain" },
    feat_2: { size: "480×160", tip: "Açık vitrin logo · contain" },
    feat_3: { size: "480×160", tip: "Açık vitrin logo · contain" },
    cell_1: { size: "400×200", tip: "Hücre görseli · cover" },
    cell_2: { size: "400×200", tip: "Hücre görseli · cover" },
    cell_3: { size: "400×200", tip: "Hücre görseli · cover" },
    cell_4: { size: "400×200", tip: "Hücre görseli · cover" },
    top_1: { size: "720×900", tip: "Yatay kart sanatı · cover" },
    top_2: { size: "720×900", tip: "Yatay kart sanatı · cover" },
    ana_1: { size: "720×900", tip: "Ana kart sanatı · cover" },
    ana_2: { size: "720×900", tip: "Ana kart sanatı · cover" },
    ana_3: { size: "720×900", tip: "Ana kart sanatı · cover" },
    gold_1: { size: "400×160", tip: "Gold logo · cover" },
    gold_2: { size: "400×160", tip: "Gold logo · cover" },
    gold_3: { size: "400×160", tip: "Gold logo · cover" },
    gold_4: { size: "400×160", tip: "Gold logo · cover" },
    gold_5: { size: "400×160", tip: "Gold logo · cover" },
    gold_6: { size: "400×160", tip: "Gold logo · cover" },
    sponsor_1: { size: "400×160", tip: "Sponsor logo · cover" },
    sponsor_2: { size: "400×160", tip: "Sponsor logo · cover" },
    sponsor_3: { size: "400×160", tip: "Sponsor logo · cover" },
    sponsor_4: { size: "400×160", tip: "Sponsor logo · cover" },
    sponsor_5: { size: "400×160", tip: "Sponsor logo · cover" },
    sponsor_6: { size: "400×160", tip: "Sponsor logo · cover" },
    sponsor_7: { size: "400×160", tip: "Sponsor logo · cover" },
    sponsor_8: { size: "400×160", tip: "Sponsor logo · cover" },
    sponsor_9: { size: "400×160", tip: "Sponsor logo · cover" },
    sponsor_10: { size: "400×160", tip: "Sponsor logo · cover" },
  };

  const MAX_EDGE = {
    banner: 1920,
    community: 800,
    featured: 1200,
    cells: 900,
    top: 1400,
    ana: 1400,
    gold: 900,
    sponsor: 900,
  };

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
  let pendingFiles = {};
  let pendingRemove = {};
  let objectUrls = {};
  let activeSection = "banner";
  let toastTimer = 0;

  const metaFor = (id) => SLOT_META[id] || { size: "1200×800", tip: "Genel içerik görseli" };

  const toast = (msg, kind = "") => {
    toastEl.hidden = !msg;
    toastEl.textContent = msg || "";
    toastEl.className = "toast" + (kind ? " " + kind : "");
    clearTimeout(toastTimer);
    if (msg) {
      toastTimer = setTimeout(() => {
        toastEl.hidden = true;
      }, 4200);
    }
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
    const { data, error } = await sb
      .from("admins")
      .select("user_id")
      .eq("user_id", userData.user.id)
      .maybeSingle();
    if (error) throw error;
    if (!data) {
      await sb.auth.signOut();
      throw new Error("Bu hesap yönetici değil.");
    }
    return userData.user;
  };

  const revokePreview = (id) => {
    if (objectUrls[id]) {
      URL.revokeObjectURL(objectUrls[id]);
      delete objectUrls[id];
    }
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

  const canvasToBlob = (canvas, type, quality) =>
    new Promise((resolve) => canvas.toBlob(resolve, type, quality));

  const prepareImageFile = async (file, section) => {
    if (!file) return null;
    const okType = /^image\/(jpeg|png|webp|gif)$/i.test(file.type);
    if (!okType) throw new Error("Yalnızca JPG, PNG, WEBP veya GIF yükleyin.");
    if (file.size > 12 * 1024 * 1024) throw new Error("Dosya çok büyük (en fazla ~12 MB ham).");

    if (/^image\/gif$/i.test(file.type)) {
      if (file.size > 5 * 1024 * 1024) throw new Error("GIF en fazla 5 MB olabilir.");
      return file;
    }

    const img = await loadImage(file);
    const maxEdge = MAX_EDGE[section] || 1600;
    const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { alpha: true });
    ctx.drawImage(img, 0, 0, width, height);

    const preferWebp = !/^image\/png$/i.test(file.type) || file.size > 900000;
    let outType = preferWebp ? "image/webp" : file.type;
    let quality = 0.82;
    let blob = await canvasToBlob(canvas, outType, quality);
    if (!blob) {
      outType = "image/jpeg";
      blob = await canvasToBlob(canvas, outType, 0.85);
    }
    if (blob && blob.size > 5 * 1024 * 1024) {
      outType = "image/jpeg";
      quality = 0.72;
      blob = await canvasToBlob(canvas, outType, quality);
    }
    if (!blob) throw new Error("Görsel sıkıştırılamadı.");
    if (blob.size > 5 * 1024 * 1024) throw new Error("Sıkıştırma sonrası dosya hâlâ 5 MB üzerinde.");

    const ext = outType === "image/webp" ? "webp" : outType === "image/png" ? "png" : "jpg";
    const base = (file.name.replace(/\.[^.]+$/, "") || "image").slice(0, 40);
    return new File([blob], `${base}.${ext}`, { type: outType, lastModified: Date.now() });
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

  const readCardFields = (card, item) => {
    item.url = card.querySelector('[data-field="url"]').value.trim();
    item.title = card.querySelector('[data-field="title"]').value.trim();
    item.subtitle = card.querySelector('[data-field="subtitle"]').value.trim();
    item.is_active = card.querySelector('[data-field="is_active"]').checked;
  };

  const previewHtmlFor = (item, meta) => {
    const previewSrc = objectUrls[item.id] || (!pendingRemove[item.id] && item.image_url) || "";
    return `<div class="preview">
      <div class="preview-frame">
        ${
          previewSrc
            ? `<img src="${escapeAttr(previewSrc)}" alt="">`
            : `<div class="empty">Görsel yok<br>Önerilen: ${escapeHtml(meta.size || "")}</div>`
        }
      </div>
      <p class="dims">Önerilen ölçü: <strong>${escapeHtml(meta.size || "—")}</strong></p>
      <p class="hint">${escapeHtml(meta.tip || "")}</p>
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
        const hasImage = Boolean(objectUrls[item.id] || (!pendingRemove[item.id] && item.image_url));

        card.innerHTML = `
          ${previewHtmlFor(item, meta)}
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
              <label>Görsel yükle / değiştir (PNG, JPG, WEBP, GIF)
                <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-file>
              </label>
              <label class="toggle">
                <input type="checkbox" data-field="is_active" ${item.is_active ? "checked" : ""}>
                Sitede göster (aktif)
              </label>
            </div>
            <div class="card-actions">
              <button type="button" class="btn" data-save>Bu öğeyi kaydet</button>
              <button type="button" class="btn soft" data-reset-file ${pendingFiles[item.id] ? "" : "hidden"}>Yüklemeyi iptal</button>
              <button type="button" class="btn ghost" data-remove-image ${hasImage ? "" : "hidden"}>Görseli kaldır</button>
            </div>
            <p class="hint" data-row-status></p>
          </div>
        `;

        const fileInput = card.querySelector("[data-file]");
        const frame = () => card.querySelector(".preview-frame");

        fileInput?.addEventListener("change", async () => {
          const file = fileInput.files?.[0];
          const status = card.querySelector("[data-row-status]");
          if (!file) return;
          try {
            status.textContent = "Görsel hazırlanıyor…";
            const prepared = await prepareImageFile(file, item.section);
            revokePreview(item.id);
            pendingFiles[item.id] = prepared;
            delete pendingRemove[item.id];
            objectUrls[item.id] = URL.createObjectURL(prepared);
            frame().innerHTML = `<img src="${escapeAttr(objectUrls[item.id])}" alt="">`;
            card.querySelector("[data-reset-file]").hidden = false;
            card.querySelector("[data-remove-image]").hidden = false;
            status.textContent = `Önizleme hazır · ${Math.round(prepared.size / 1024)} KB`;
            toast("Görsel önizlendi. Kaydetmeyi unutmayın.", "ok");
          } catch (err) {
            fileInput.value = "";
            status.textContent = "";
            toast(err.message || "Görsel hazırlanamadı.", "err");
          }
        });

        card.querySelector("[data-reset-file]")?.addEventListener("click", () => {
          revokePreview(item.id);
          delete pendingFiles[item.id];
          fileInput.value = "";
          card.querySelector("[data-reset-file]").hidden = true;
          const src = !pendingRemove[item.id] && item.image_url;
          frame().innerHTML = src
            ? `<img src="${escapeAttr(src)}" alt="">`
            : `<div class="empty">Görsel yok<br>Önerilen: ${escapeHtml(meta.size || "")}</div>`;
          card.querySelector("[data-remove-image]").hidden = !src;
          card.querySelector("[data-row-status]").textContent = "Yükleme iptal edildi.";
        });

        card.querySelector("[data-remove-image]")?.addEventListener("click", () => {
          revokePreview(item.id);
          delete pendingFiles[item.id];
          pendingRemove[item.id] = true;
          if (fileInput) fileInput.value = "";
          card.querySelector("[data-reset-file]").hidden = true;
          frame().innerHTML = `<div class="empty">Görsel kaldırılacak<br>Önerilen: ${escapeHtml(meta.size || "")}</div>`;
          card.querySelector("[data-remove-image]").hidden = true;
          card.querySelector("[data-row-status]").textContent = "Görsel kaldırıldı — kaydedince siteden düşer.";
          toast("Görsel kaldırma bekliyor. Kaydedin.", "warn");
        });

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

  const uploadFile = async (sb, itemId, file) => {
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
    const path = `${itemId}/${Date.now()}.${ext}`;
    const { error } = await sb.storage.from("media").upload(path, file, {
      cacheControl: "3600",
      upsert: true,
      contentType: file.type || "image/jpeg",
    });
    if (error) throw error;
    const { data } = sb.storage.from("media").getPublicUrl(path);
    return `${data.publicUrl}?v=${Date.now()}`;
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
    toast("Kaydediliyor…");

    try {
      await requireAdmin(sb);
      readCardFields(card, item);

      if (pendingFiles[id]) {
        const publicUrl = await uploadFile(sb, id, pendingFiles[id]);
        item.image_url = publicUrl;
        revokePreview(id);
        delete pendingFiles[id];
        delete pendingRemove[id];
        card.querySelector("[data-reset-file]").hidden = true;
        const fileInput = card.querySelector("[data-file]");
        if (fileInput) fileInput.value = "";
      } else if (pendingRemove[id]) {
        item.image_url = null;
        delete pendingRemove[id];
      }

      const payload = {
        id: item.id,
        section: item.section,
        label: item.label,
        title: item.title || null,
        subtitle: item.subtitle || null,
        url: item.url || null,
        image_url: item.image_url || null,
        is_active: Boolean(item.is_active),
        sort_order: item.sort_order,
        updated_at: new Date().toISOString(),
      };

      const { error } = await sb.from("site_items").upsert(payload, { onConflict: "id" });
      if (error) throw error;

      const { data: check, error: checkErr } = await sb
        .from("site_items")
        .select("id,image_url,url,is_active,updated_at")
        .eq("id", id)
        .single();
      if (checkErr) throw checkErr;
      item.image_url = check.image_url;
      item.url = check.url;
      item.is_active = check.is_active;
      item.updated_at = check.updated_at;

      const frame = card.querySelector(".preview-frame");
      const meta = metaFor(id);
      if (frame) {
        frame.innerHTML = item.image_url
          ? `<img src="${escapeAttr(item.image_url)}" alt="">`
          : `<div class="empty">Görsel yok<br>Önerilen: ${escapeHtml(meta.size || "")}</div>`;
      }
      card.querySelector("[data-remove-image]").hidden = !item.image_url;
      status.textContent = "Kaydedildi ve doğrulandı.";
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
    const { data, error } = await sb.from("site_items").select("*").order("sort_order", { ascending: true });
    if (error) throw error;
    Object.keys(objectUrls).forEach(revokePreview);
    pendingFiles = {};
    pendingRemove = {};
    items = data || [];
    if (!SECTIONS.some((s) => s.id === activeSection && items.some((i) => i.section === s.id))) {
      activeSection = SECTIONS.find((s) => items.some((i) => i.section === s.id))?.id || "banner";
    }
    renderNav();
    renderList();
    toast(`${items.length} içerik yüklendi · hepsi görsel destekli.`, "ok");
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

    if (!configured) {
      markMissingConfig();
      return;
    }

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
    } else {
      showLogin();
    }
  };

  $("#login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    loginError.hidden = true;
    const sb = ensureClient();
    if (!sb) return;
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
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  function escapeAttr(s) {
    return escapeHtml(s).replace(/'/g, "&#39;");
  }

  boot();
})();
