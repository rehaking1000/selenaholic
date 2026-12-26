(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  const LAYOUT_LABELS = {
    full_banner: "Tam Genişlik Banner",
    single: "Tek Sponsor Kartı",
    grid: "Izgara Düzeni",
    slider: "Yatay Kaydırmalı Alan",
    carousel: "Otomatik Kayan Görseller",
    list: "Dikey Liste",
    logo_only: "Yalnızca Logo",
    image_only: "Sadece Görsel",
    custom: "Özel İçerik Düzeni",
  };

  const FIT_LABELS = {
    auto: "Otomatik Boyutlandır",
    contain: "Görselin Tamamını Göster",
    cover: "Alanı Tamamen Doldur",
  };

  const MODE_LABELS = {
    image_only: "Sadece Görsel",
    custom: "Özel İçerik",
  };

  const HOME_LAYOUT = {
    banner: "Ana sayfada kayan banner",
    community_1: "Ana sayfada tam genişlik şerit",
    community_2: "Ana sayfada tam genişlik şerit",
    featured: "Ana sayfada yatay özel kartlar",
    cells: "Ana sayfada 4 hücre",
    top: "Ana sayfada 2 sütun bilgisayar, 3 sütun telefon",
    ana: "Ana sayfada 3 sütun",
    gold: "Ana sayfada 3 sütun",
    sponsor: "Ana sayfada 4 sütun bilgisayar, 3 sütun telefon",
  };

  const HOME_COLS = {
    banner: { colsDesktop: 1, colsMobile: 1, gap: 16 },
    community_1: { colsDesktop: 1, colsMobile: 1, gap: 16 },
    community_2: { colsDesktop: 1, colsMobile: 1, gap: 16 },
    featured: { colsDesktop: 1, colsMobile: 1, gap: 16 },
    cells: { colsDesktop: 4, colsMobile: 4, gap: 16 },
    top: { colsDesktop: 2, colsMobile: 3, gap: 20 },
    ana: { colsDesktop: 3, colsMobile: 3, gap: 20 },
    gold: { colsDesktop: 3, colsMobile: 3, gap: 18 },
    sponsor: { colsDesktop: 4, colsMobile: 3, gap: 16 },
  };

  let previewReady = false;

  const loginView = $("#login-view");
  const adminView = $("#admin-view");
  const toastEl = $("#toast");
  const loginError = $("#login-error");
  const configHint = $("#config-hint");
  const statusLine = $("#status-line");

  let supabaseUrl = "";
  let supabaseAnonKey = "";
  let configured = false;
  let client = null;
  let draft = null;
  let publishedSnapshot = null;
  let dirty = false;
  let activeTab = "sections";
  let activeSectionId = null;
  let previewVp = "desktop";
  let toastTimer = 0;
  let busy = false;
  let sourceLabel = "yerleşik örnek";

  const escapeHtml = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  const escapeAttr = (s) => escapeHtml(s).replace(/'/g, "&#39;");

  const toast = (msg, kind = "ok") => {
    toastEl.hidden = false;
    toastEl.className = `toast ${kind}`;
    toastEl.textContent = msg || "";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 4500);
  };

  const previewWidth = () => (previewVp === "mobile" ? 390 : previewVp === "tablet" ? 768 : 1440);

  const fitPreviewFrame = (contentHeight) => {
    const frame = $("#preview-frame");
    const iframe = $("#preview-iframe");
    if (!frame || !iframe) return;
    const width = previewWidth();
    iframe.style.width = `${width}px`;
    if (contentHeight) iframe.style.height = `${Math.max(480, contentHeight)}px`;
    const available = Math.max(280, frame.clientWidth - 2);
    const scale = Math.min(1, available / width);
    iframe.style.transform = `scale(${scale})`;
    frame.style.height = `${Math.ceil((contentHeight || iframe.offsetHeight) * scale) + 8}px`;
  };

  const refreshLivePreview = () => {
    const iframe = $("#preview-iframe");
    if (!iframe || !draft || !previewReady) return;
    iframe.contentWindow?.postMessage({ type: "selena-preview", doc: draft }, location.origin);
    fitPreviewFrame();
  };

  const setDirty = (on) => {
    dirty = on;
    statusLine.textContent = on
      ? `Taslak (${sourceLabel}) · kaydedilmemiş değişiklikler var`
      : `Taslak (${sourceLabel}) · kaydedildi`;
    refreshLivePreview();
  };

  const withBusy = async (fn) => {
    if (busy) {
      toast("İşlem sürüyor, lütfen bekleyin…", "warn");
      return;
    }
    busy = true;
    try {
      await fn();
    } finally {
      busy = false;
    }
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
    const { data: ok, error } = await sb.rpc("is_admin");
    if (error) throw new Error(`Yetki kontrolü başarısız: ${error.message}`);
    if (!ok) throw new Error("Bu hesap yönetici değil.");
    return userData.user;
  };

  const CMS = () => window.SelenaCMS;

  const colorPair = (hexField, textValue, dataAttr) => {
    const hex = /^#[0-9a-fA-F]{6}$/.test(String(textValue || "").trim())
      ? String(textValue).trim()
      : "#e8b4a0";
    return `<div class="color-pair">
      <input type="color" data-color-for="${dataAttr}" value="${escapeAttr(hex)}" aria-label="Renk seçici">
      <input data-f="${dataAttr}" type="text" value="${escapeAttr(textValue || "")}" placeholder="#e8b4a0">
    </div>`;
  };

  const hint = (text) => `<p class="field-hint">${escapeHtml(text)}</p>`;

  const verifyDocRow = async (sb, id) => {
    const { data, error } = await sb
      .from("site_items")
      .select("id,image_url,updated_at,is_active")
      .eq("id", id)
      .maybeSingle();
    if (error) throw new Error(`Kayıt doğrulanamadı: ${error.message}`);
    if (!data) throw new Error("Kayıt yazıldı görünüyor ama okunamadı. Yetki veya RLS politikasını kontrol edin.");
    const doc = CMS().parseDocRow(data);
    if (!doc || !Array.isArray(doc.sections)) {
      throw new Error("Kayıt okundu fakat CMS belgesi geçersiz.");
    }
    return doc;
  };

  const mirrorToStorage = async (sb, kind, doc) => {
    try {
      const path = kind === "published" ? "cms/published.json" : "cms/draft.json";
      const blob = new Blob([JSON.stringify(doc)], { type: "application/json" });
      const { error } = await sb.storage.from("media").upload(path, blob, {
        upsert: true,
        contentType: "application/json",
        cacheControl: "60",
      });
      if (error) return { ok: false, message: error.message };
      return { ok: true };
    } catch (err) {
      return { ok: false, message: err.message || String(err) };
    }
  };

  const loadDocs = async (sb) => {
    const { DOC_PUBLISHED, DOC_DRAFT, parseDocRow, normalizeDoc, packDocRow, clone } = CMS();
    const { data, error } = await sb
      .from("site_items")
      .select("id,image_url,updated_at,is_active")
      .in("id", [DOC_PUBLISHED, DOC_DRAFT]);
    if (error) throw new Error(`İçerik okunamadı: ${error.message}`);
    const rows = data || [];
    let pub = parseDocRow(rows.find((r) => r.id === DOC_PUBLISHED));
    let dr = parseDocRow(rows.find((r) => r.id === DOC_DRAFT));

    // First admin session: bootstrap missing CMS documents from the built-in seed.
    // Without these rows the public site ignores admin edits and always shows the seed.
    if (!pub && !dr) {
      const seedDoc = normalizeDoc(window.__SELENA_CMS_SEED__);
      seedDoc.updatedAt = new Date().toISOString();
      toast("İlk kurulum: yerleşik içerik veritabanına yazılıyor…", "warn");
      const pubPayload = packDocRow(DOC_PUBLISHED, seedDoc, { draft: false });
      const draftPayload = packDocRow(DOC_DRAFT, seedDoc, { draft: true });
      const { error: pubErr } = await sb.from("site_items").upsert(pubPayload, { onConflict: "id" });
      if (pubErr) {
        throw new Error(
          `Yayın belgesi oluşturulamadı: ${pubErr.message}. Yönetici yetkisini ve site_items yazma iznini kontrol edin.`
        );
      }
      const { error: draftErr } = await sb.from("site_items").upsert(draftPayload, { onConflict: "id" });
      if (draftErr) {
        throw new Error(`Taslak belgesi oluşturulamadı: ${draftErr.message}`);
      }
      pub = await verifyDocRow(sb, DOC_PUBLISHED);
      dr = await verifyDocRow(sb, DOC_DRAFT);
      await mirrorToStorage(sb, "published", pub);
      await mirrorToStorage(sb, "draft", dr);
      toast("Kurulum tamam. Artık kaydet / yayınla siteyi günceller.", "ok");
      sourceLabel = "veritabanı";
    } else {
      sourceLabel = pub || dr ? "veritabanı" : "yerleşik örnek";
    }

    publishedSnapshot = pub || normalizeDoc(window.__SELENA_CMS_SEED__);
    draft = clone(dr || publishedSnapshot);
    CMS().sortInPlace(draft);
    if (!activeSectionId && draft.sections[0]) activeSectionId = draft.sections[0].id;
    if (!pub) {
      toast(
        "Uyarı: Yayın belgesi yok. Ziyaretçiler yerleşik örneği görüyor. Değişikliklerin sitede görünmesi için Yayınla’ya basın.",
        "warn"
      );
      sourceLabel = dr ? "yalnızca taslak" : "yerleşik örnek";
    }
    setDirty(Boolean(dr && pub) && JSON.stringify(dr) !== JSON.stringify(publishedSnapshot));
  };

  const saveDoc = async (kind) => {
    const sb = ensureClient();
    if (!sb) throw new Error("Bağlantı kurulamadı.");
    await requireAdmin(sb);
    const { DOC_PUBLISHED, DOC_DRAFT, packDocRow, clone, sortInPlace } = CMS();
    sortInPlace(draft);
    draft.updatedAt = new Date().toISOString();
    const id = kind === "published" ? DOC_PUBLISHED : DOC_DRAFT;
    const payload = packDocRow(id, draft, { draft: kind !== "published" });
    const { error } = await sb.from("site_items").upsert(payload, { onConflict: "id" });
    if (error) throw new Error(`Kayıt başarısız — veritabanına yazılamadı: ${error.message}`);

    // Never claim success without a verified read-back.
    const verified = await verifyDocRow(sb, id);
    const mirror = await mirrorToStorage(sb, kind === "published" ? "published" : "draft", verified);
    sourceLabel = "veritabanı";

    if (kind === "published") {
      publishedSnapshot = clone(verified);
      const draftPayload = packDocRow(DOC_DRAFT, verified, { draft: true });
      const { error: draftErr } = await sb.from("site_items").upsert(draftPayload, { onConflict: "id" });
      if (draftErr) {
        setDirty(true);
        throw new Error(
          `Site yayınlandı fakat taslak senkronu başarısız: ${draftErr.message}. Yayın belgesini kontrol edin.`
        );
      }
      await verifyDocRow(sb, DOC_DRAFT);
      await mirrorToStorage(sb, "draft", verified);
      setDirty(false);
      toast(
        mirror.ok
          ? "Yayınlama doğrulandı. Site güncellendi."
          : `Yayınlama doğrulandı (depolama yedeği atlandı: ${mirror.message}). Site güncellendi.`,
        mirror.ok ? "ok" : "warn"
      );
    } else {
      draft = clone(verified);
      setDirty(false);
      toast(
        mirror.ok
          ? "Taslak kaydı doğrulandı (henüz yayında değil)."
          : `Taslak kaydı doğrulandı (depolama yedeği atlandı: ${mirror.message}).`,
        mirror.ok ? "ok" : "warn"
      );
    }
    renderAll();
  };

  const uploadImage = async (file, folder) => {
    const sb = ensureClient();
    if (!sb) throw new Error("Bağlantı kurulamadı.");
    await requireAdmin(sb);
    const prepared = await window.SelenaImage.prepareImageFile(file);
    const ext = (prepared.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
    const path = `${folder}/${Date.now()}.${ext}`;
    const { error } = await sb.storage.from("media").upload(path, prepared, {
      cacheControl: "60",
      upsert: true,
      contentType: prepared.type || "image/png",
    });
    if (error) throw new Error(`Görsel yüklenemedi. Lütfen tekrar deneyin. (${error.message})`);
    const { data } = sb.storage.from("media").getPublicUrl(path);
    if (!data?.publicUrl) throw new Error("Görsel adresi alınamadı. Lütfen tekrar deneyin.");
    const url = `${String(data.publicUrl).split("?")[0]}?v=${Date.now()}`;
    return { url, meta: prepared.__meta || null };
  };

  const findSection = (id) => draft.sections.find((s) => s.id === id);

  const bindColorPairs = (root, onChange) => {
    root.querySelectorAll("[data-color-for]").forEach((picker) => {
      const key = picker.getAttribute("data-color-for");
      const text = root.querySelector(`[data-f="${key}"]`);
      picker.addEventListener("input", () => {
        if (text) text.value = picker.value;
        onChange(key, picker.value);
      });
      text?.addEventListener("input", () => {
        const v = text.value.trim();
        if (/^#[0-9a-fA-F]{6}$/.test(v)) picker.value = v;
        onChange(key, v === "" ? null : v);
      });
    });
  };

  /* ---------------- sections ---------------- */
  const renderSections = () => {
    const root = $("#sections-list");
    root.innerHTML = "";
    CMS().sortInPlace(draft);
    if (!draft.sections.length) {
      root.innerHTML = `<div class="empty-state">Henüz alan yok. <strong>+ Yeni Alan Oluştur</strong> ile başlayın.</div>`;
      return;
    }

    draft.sections.forEach((sec, index) => {
      const card = document.createElement("article");
      card.className = "cms-admin-card";
      card.draggable = true;
      card.dataset.sectionId = sec.id;
      const open = index === 0;
      const homeCols = HOME_COLS[sec.key] || null;
      const colsDesktop = homeCols ? homeCols.colsDesktop : sec.colsDesktop;
      const colsMobile = homeCols ? homeCols.colsMobile : sec.colsMobile;
      const gap = homeCols ? homeCols.gap : sec.gap;
      card.innerHTML = `
        <div class="row">
          <div>
            <h3>${escapeHtml(sec.name)}</h3>
            <p class="muted small">${escapeHtml(HOME_LAYOUT[sec.key] || LAYOUT_LABELS[sec.layout] || sec.layout)} · ${sec.items.length} sponsor · ${sec.visible ? "Görünür" : "Gizli"}</p>
          </div>
          <div class="card-actions">
            <button type="button" class="btn soft" data-act="add-item">+ Sponsor Ekle</button>
            <button type="button" class="btn ghost" data-act="up" title="Yukarı Taşı">↑ Yukarı Taşı</button>
            <button type="button" class="btn ghost" data-act="down" title="Aşağı Taşı">↓ Aşağı Taşı</button>
            <button type="button" class="btn ghost" data-act="dup">Çoğalt</button>
            <button type="button" class="btn ghost" data-act="toggle">${sec.visible ? "Gizle" : "Göster"}</button>
            <button type="button" class="btn danger" data-act="del">Sil</button>
          </div>
        </div>
        <details class="editor-block" ${open ? "open" : ""}>
          <summary>Alan ayarlarını düzenle</summary>
          <div class="editor-body">
            <div class="cat-title">Genel Bilgiler</div>
            <div class="grid-2">
              <label>Alan adı
                <input data-f="name" type="text" value="${escapeAttr(sec.name)}" placeholder="Örn. Gold Sponsorlar">
              </label>
              <label>Kısa açıklama
                <input data-f="description" type="text" value="${escapeAttr(sec.description || "")}" placeholder="İsteğe bağlı">
              </label>
              <label>İkon (isteğe bağlı)
                <input data-f="icon" type="text" value="${escapeAttr(sec.icon || "")}" placeholder="Örn. yıldız">
              </label>
            </div>
            ${
              HOME_LAYOUT[sec.key]
                ? `<p class="home-layout-note">${escapeHtml(HOME_LAYOUT[sec.key])}. Bu alanın dizilimi ana sayfadaki sponsor düzenine bağlıdır.</p>`
                : hint("Görünüm düzeni, sponsorların sitede nasıl dizileceğini belirler.")
            }

            <div class="cat-title">Görünüm Ayarları</div>
            <div class="grid-3">
              <label>Görünüm düzeni
                <select data-f="layout" ${HOME_LAYOUT[sec.key] ? "disabled" : ""}>
                  ${CMS().LAYOUTS.map((l) => `<option value="${l}" ${sec.layout === l ? "selected" : ""}>${escapeHtml(LAYOUT_LABELS[l] || l)}</option>`).join("")}
                </select>
              </label>
              <label>Bilgisayar sütun sayısı
                <input data-f="colsDesktop" type="number" min="1" max="8" value="${colsDesktop}" ${HOME_LAYOUT[sec.key] ? "disabled" : ""}>
              </label>
              <label>Telefon sütun sayısı
                <input data-f="colsMobile" type="number" min="1" max="4" value="${colsMobile}" ${HOME_LAYOUT[sec.key] ? "disabled" : ""}>
              </label>
              <label>Kart aralığı (px)
                <input data-f="gap" type="number" min="0" max="64" value="${gap}" ${HOME_LAYOUT[sec.key] ? "disabled" : ""}>
              </label>
            </div>
            ${HOME_LAYOUT[sec.key] ? "" : hint("Bilgisayar sütun sayısı: bilgisayarda yan yana kaç sponsor gösterileceğini belirler.")}
            ${HOME_LAYOUT[sec.key] ? "" : hint("Telefon sütun sayısı: telefonda yan yana kaç sponsor gösterileceğini belirler.")}

            <div class="cat-title">Renkler</div>
            <div class="grid-3">
              <label>Vurgu rengi${colorPair("accent", sec.colors.accent, "accent")}</label>
              <label>Çerçeve rengi${colorPair("border", sec.colors.border, "border")}</label>
              <label>Arka plan rengi${colorPair("background", sec.colors.background, "background")}</label>
            </div>

            <label class="toggle"><input data-f="showSectionTitle" type="checkbox" ${sec.showSectionTitle ? "checked" : ""}> Alan başlığını sitede göster</label>
            ${hint("Yalnızca alan başlığı metnini açar/kapatır. Görselin içine gömülü yazılar (ör. Telegram afişindeki metin) bu kutudan gizlenmez; bunun için görseli değiştirin veya buton/logo kutularını kapatın.")}

            <div class="cat-title">Alan arka plan görseli</div>
            <div class="upload-row">
              ${sec.backgroundImage ? `<img class="thumb" src="${escapeAttr(sec.backgroundImage)}" alt="">` : `<div class="thumb empty-thumb">Görsel yok</div>`}
              <div>
                <label class="btn soft file-btn">Görsel Yükle
                  <input data-f="bgfile" type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden>
                </label>
                <button type="button" class="btn ghost" data-act="clear-bg" ${sec.backgroundImage ? "" : "hidden"}>Görseli Kaldır</button>
              </div>
            </div>
          </div>
        </details>
      `;

      const applyField = async (el) => {
        const f = el.getAttribute("data-f");
        if (f === "bgfile") {
          const file = el.files?.[0];
          if (!file) return;
          await withBusy(async () => {
            try {
              toast("Görsel yükleniyor…", "warn");
              const { url } = await uploadImage(file, `sections/${sec.id}`);
              sec.backgroundImage = url;
              setDirty(true);
              renderSections();
              toast("Görsel başarıyla yüklendi.", "ok");
            } catch (err) {
              toast(err.message, "err");
            }
          });
          return;
        }
        if (f === "showSectionTitle") sec.showSectionTitle = el.checked === true;
        else if (f === "colsDesktop" || f === "colsMobile" || f === "gap") sec[f] = Number(el.value);
        else if (f === "layout") sec.layout = el.value;
        else if (f === "accent" || f === "border" || f === "background") {
          /* handled by color pair */
        } else sec[f] = el.value;
        setDirty(true);
        if (activeTab === "preview" || f === "showSectionTitle" || f === "layout" || f === "visible") {
          refreshLivePreview();
        }
      };

      card.querySelectorAll("[data-f]").forEach((el) => {
        el.addEventListener("change", () => applyField(el));
        if (el.type === "text" || el.type === "number") el.addEventListener("input", () => setDirty(true));
      });

      bindColorPairs(card, (key, value) => {
        sec.colors[key] = value || "";
        setDirty(true);
      });

      card.querySelectorAll("[data-act]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const act = btn.getAttribute("data-act");
          if (act === "add-item") {
            sec.items.push(
              CMS().defaultItem({
                name: "Yeni sponsor",
                sortOrder: (sec.items.length + 1) * 10,
                displayMode: sec.layout === "carousel" || sec.layout === "full_banner" ? "image_only" : "custom",
              })
            );
            activeSectionId = sec.id;
            setDirty(true);
            switchTab("items");
            toast("Sponsor başarıyla eklendi.", "ok");
          } else if (act === "up") {
            CMS().reorderSection(draft, sec.id, -1);
            setDirty(true);
            renderSections();
          } else if (act === "down") {
            CMS().reorderSection(draft, sec.id, 1);
            setDirty(true);
            renderSections();
          } else if (act === "dup") {
            const copy = CMS().normalizeSection({
              ...CMS().clone(sec),
              id: CMS().uid("sec"),
              key: CMS().uid("key"),
              name: `${sec.name} kopyası`,
              items: sec.items.map((it) => ({
                ...CMS().clone(it),
                id: CMS().uid("item"),
                name: `${it.name} kopyası`,
              })),
            });
            draft.sections.push(copy);
            setDirty(true);
            renderSections();
            toast("Alan çoğaltıldı.", "ok");
          } else if (act === "toggle") {
            sec.visible = !sec.visible;
            setDirty(true);
            renderSections();
            toast(sec.visible ? "Alan gösteriliyor." : "Alan gizlendi.", "ok");
          } else if (act === "clear-bg") {
            sec.backgroundImage = null;
            setDirty(true);
            renderSections();
          } else if (act === "del") {
            if (!window.confirm("Bu alanı ve içerisindeki tüm sponsorları silmek istediğinizden emin misiniz?")) return;
            draft.sections = draft.sections.filter((s) => s.id !== sec.id);
            if (activeSectionId === sec.id) activeSectionId = draft.sections[0]?.id || null;
            setDirty(true);
            renderAll();
            toast("Alan silindi.", "ok");
          }
        });
      });

      card.addEventListener("dragstart", (e) => e.dataTransfer.setData("text/section-id", sec.id));
      card.addEventListener("dragover", (e) => e.preventDefault());
      card.addEventListener("drop", (e) => {
        e.preventDefault();
        const fromId = e.dataTransfer.getData("text/section-id");
        if (!fromId || fromId === sec.id) return;
        const from = draft.sections.findIndex((s) => s.id === fromId);
        const to = draft.sections.findIndex((s) => s.id === sec.id);
        if (from < 0 || to < 0) return;
        const [moved] = draft.sections.splice(from, 1);
        draft.sections.splice(to, 0, moved);
        draft.sections.forEach((s, i) => {
          s.sortOrder = (i + 1) * 10;
        });
        setDirty(true);
        renderSections();
      });

      root.appendChild(card);
    });
  };

  /* ---------------- items ---------------- */
  const fillSectionSelect = () => {
    const sel = $("#items-section-select");
    sel.innerHTML = draft.sections
      .map((s) => `<option value="${escapeAttr(s.id)}" ${s.id === activeSectionId ? "selected" : ""}>${escapeHtml(s.name)}</option>`)
      .join("");
  };

  const renderItems = () => {
    fillSectionSelect();
    const root = $("#items-list");
    root.innerHTML = "";
    const sec = findSection(activeSectionId);
    if (!sec) {
      root.innerHTML = `<div class="empty-state">Önce bir alan oluşturun.</div>`;
      return;
    }
    if (!sec.items.length) {
      root.innerHTML = `<div class="empty-state">Bu alanda henüz sponsor yok. <strong>+ Sponsor Ekle</strong> ile ekleyin.</div>`;
      return;
    }

    sec.items
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .forEach((item, index) => {
        const card = document.createElement("article");
        card.className = "cms-admin-card";
        card.draggable = true;
        card.dataset.itemId = item.id;
        const nw = item.image?.naturalWidth;
        const nh = item.image?.naturalHeight;
        const open = index === 0;
        card.innerHTML = `
          <div class="row">
            <div>
              <p class="drag-hint" aria-hidden="true">↕ Sürükle</p>
              <h3>${escapeHtml(item.name)}</h3>
              <p class="muted small">${escapeHtml(MODE_LABELS[item.displayMode] || item.displayMode)} · ${item.visible ? "Aktif" : "Pasif"}</p>
              <p class="dim-chip">${nw && nh ? `Yüklenen görsel boyutu: <strong>${nw}×${nh} px</strong>` : "Henüz görsel yüklenmedi"}</p>
            </div>
            <div class="card-actions">
              <button type="button" class="btn ghost" data-act="up">↑ Yukarı Taşı</button>
              <button type="button" class="btn ghost" data-act="down">↓ Aşağı Taşı</button>
              <button type="button" class="btn ghost" data-act="dup">Çoğalt</button>
              <button type="button" class="btn ghost" data-act="toggle">${item.visible ? "Pasif yap" : "Aktif yap"}</button>
              <button type="button" class="btn danger" data-act="del">Sil</button>
            </div>
          </div>
          <details class="editor-block" ${open ? "open" : ""}>
            <summary>Sponsoru düzenle</summary>
            <div class="editor-body">
              <div class="cat-title">Genel Bilgiler</div>
              <div class="grid-2">
                <label>Sponsor adı
                  <input data-f="name" type="text" value="${escapeAttr(item.name)}">
                </label>
                <label>Görünüm modu
                  <select data-f="displayMode">
                    <option value="image_only" ${item.displayMode === "image_only" ? "selected" : ""}>${MODE_LABELS.image_only}</option>
                    <option value="custom" ${item.displayMode === "custom" ? "selected" : ""}>${MODE_LABELS.custom}</option>
                  </select>
                </label>
                <label>Başka alana taşı
                  <select data-f="moveTo">
                    ${draft.sections.map((s) => `<option value="${escapeAttr(s.id)}" ${s.id === sec.id ? "selected" : ""}>${escapeHtml(s.name)}</option>`).join("")}
                  </select>
                </label>
                <label class="toggle tight"><input data-f="visible" type="checkbox" ${item.visible ? "checked" : ""}> Sitede görünür</label>
              </div>
              ${hint("Sadece Görsel: yüklediğiniz tasarımı ekstra yazı/logo/buton eklemeden gösterir.")}

              <div class="cat-title">Yazılar</div>
              <div class="grid-2">
                <label>Başlık
                  <input data-f="title" type="text" value="${escapeAttr(item.title ?? "")}" placeholder="Boş bırakılırsa görünmez">
                </label>
                <label>Açıklama
                  <input data-f="description" type="text" value="${escapeAttr(item.description ?? "")}" placeholder="Boş bırakılırsa görünmez">
                </label>
                <label>İkinci açıklama
                  <input data-f="secondary" type="text" value="${escapeAttr(item.secondary ?? "")}">
                </label>
                <label>Rozet
                  <input data-f="badge" type="text" value="${escapeAttr(item.badge ?? "")}" placeholder="Örn. Özel">
                </label>
                <label>Buton yazısı
                  <input data-f="buttonText" type="text" value="${escapeAttr(item.buttonText ?? "")}" placeholder="Boş = buton yok">
                </label>
              </div>
              <div class="checks">
                <label class="toggle"><input data-f="showTitle" type="checkbox" ${item.showTitle ? "checked" : ""}> Başlığı göster</label>
                <label class="toggle"><input data-f="showDescription" type="checkbox" ${item.showDescription ? "checked" : ""}> Açıklamayı göster</label>
                <label class="toggle"><input data-f="showBadge" type="checkbox" ${item.showBadge ? "checked" : ""}> Rozeti göster</label>
                <label class="toggle"><input data-f="showButton" type="checkbox" ${item.showButton ? "checked" : ""}> Butonu göster</label>
                <label class="toggle"><input data-f="showLogo" type="checkbox" ${item.showLogo ? "checked" : ""}> Logoyu göster</label>
              </div>

              <div class="cat-title">Bağlantılar</div>
              <label>Hedef bağlantı (URL)
                <input data-f="url" type="url" value="${escapeAttr(item.url ?? "")}" placeholder="https://">
              </label>
              ${hint("Boş bırakılırsa kart tıklanamaz.")}

              <div class="cat-title">Boyutlar</div>
              <div class="grid-3">
                <label>Kart yüksekliği (px)
                  <input data-f="cardHeight" type="number" min="48" max="720" value="${item.cardHeight ?? ""}" placeholder="Otomatik">
                </label>
                <label>Banner yüksekliği (px)
                  <input data-f="bannerHeight" type="number" min="48" max="720" value="${item.bannerHeight ?? ""}" placeholder="Otomatik">
                </label>
                <label>Logo boyutu (px)
                  <input data-f="logoSize" type="number" min="16" max="240" value="${item.logoSize ?? ""}" placeholder="Otomatik">
                </label>
              </div>
              ${hint("Boş bırakılırsa kart, bölüm düzenindeki otomatik boyutu kullanır. Sürükleyerek sıralayın.")}

              <div class="cat-title">Görseller ve Logo</div>
              <div class="grid-3">
                <div class="media-box">
                  <p class="drop-title">Banner / ana görsel</p>
                  ${item.bannerUrl ? `<img class="thumb" src="${escapeAttr(item.bannerUrl)}" alt="">` : `<div class="thumb empty-thumb">Banner yok</div>`}
                  <label class="btn soft file-btn">Görsel Yükle<input data-up="bannerUrl" type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden></label>
                  <button type="button" class="btn ghost" data-clear="bannerUrl" ${item.bannerUrl ? "" : "hidden"}>Görseli Kaldır</button>
                </div>
                <div class="media-box">
                  <p class="drop-title">Logo</p>
                  ${item.logoUrl ? `<img class="thumb" src="${escapeAttr(item.logoUrl)}" alt="">` : `<div class="thumb empty-thumb">Logo yok</div>`}
                  <label class="btn soft file-btn">Görsel Yükle<input data-up="logoUrl" type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden></label>
                  <button type="button" class="btn ghost" data-clear="logoUrl" ${item.logoUrl ? "" : "hidden"}>Görseli Kaldır</button>
                </div>
                <div class="media-box">
                  <p class="drop-title">Arka plan</p>
                  ${item.backgroundUrl ? `<img class="thumb" src="${escapeAttr(item.backgroundUrl)}" alt="">` : `<div class="thumb empty-thumb">Arka plan yok</div>`}
                  <label class="btn soft file-btn">Görsel Yükle<input data-up="backgroundUrl" type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden></label>
                  <button type="button" class="btn ghost" data-clear="backgroundUrl" ${item.backgroundUrl ? "" : "hidden"}>Görseli Kaldır</button>
                </div>
              </div>

              <div class="cat-title">Görsel Konumlandırma</div>
              ${hint("Her görsel için sürükleyerek konumlandırın, yakınlaştırın; bilgisayar / tablet / telefon ayarları ayrıdır.")}
              <div data-pos-host="banner"></div>
              <div data-pos-host="logo"></div>
              <div data-pos-host="background"></div>

              <div class="cat-title">Görünüm Ayarları</div>
              <div class="grid-3">
                <label>Çerçeve rengi${colorPair("borderColor", item.borderColor, "borderColor")}</label>
                <label>Arka plan rengi${colorPair("backgroundColor", item.backgroundColor, "backgroundColor")}</label>
                <label>Yazı rengi${colorPair("textColor", item.textColor, "textColor")}</label>
                <label>Karartma (0–1)
                  <input data-f="overlayOpacity" type="number" min="0" max="1" step="0.05" value="${item.overlayOpacity ?? 0}">
                </label>
                <label>Kesme modu (isteğe bağlı)
                  <select data-fit-role="image">
                    ${Object.entries(FIT_LABELS)
                      .map(([k, lab]) => `<option value="${k}" ${item.image.fit === k ? "selected" : ""}>${lab}</option>`)
                      .join("")}
                  </select>
                </label>
              </div>
              ${hint("Karartma yalnızca özel içerik modunda ve siz açtığınızda uygulanır. Alanı Tamamen Doldur kırpabilir — yalnızca bilerek seçin.")}
            </div>
          </details>
        `;

        // Ensure position configs exist
        item.image = window.SelenaImage.normalizeConfig(item.image);
        item.logoImage = window.SelenaImage.normalizeConfig(item.logoImage || { fit: "contain" });
        item.bgImage = window.SelenaImage.normalizeConfig(item.bgImage || { fit: "cover" });

        const mark = () => setDirty(true);

        card.querySelectorAll("[data-f]").forEach((el) => {
          el.addEventListener("change", () => {
            const f = el.getAttribute("data-f");
            if (f === "moveTo") {
              if (el.value !== sec.id) {
                CMS().moveItem(draft, item.id, el.value);
                activeSectionId = el.value;
                mark();
                renderItems();
                toast("Sponsor başka alana taşındı.", "ok");
              }
              return;
            }
            if (el.type === "checkbox") item[f] = el.checked;
            else if (f === "overlayOpacity") item.overlayOpacity = Number(el.value);
            else if (f === "cardHeight" || f === "logoSize" || f === "bannerHeight") {
              const raw = String(el.value || "").trim();
              item[f] = raw === "" ? null : Number(raw);
            }
            else if (f === "displayMode") {
              item.displayMode = el.value;
              if (el.value === "image_only") {
                item.showLogo = false;
                item.showTitle = false;
                item.showDescription = false;
                item.showBadge = false;
                item.showButton = false;
                item.overlayOpacity = 0;
                item.image.fit = "contain";
              }
              renderItems();
            } else if (
              ["title", "description", "secondary", "badge", "buttonText", "url", "borderColor", "backgroundColor", "textColor", "name"].includes(f)
            ) {
              const v = el.value;
              item[f] = v.trim() === "" ? null : v;
              if (f === "title") item.showTitle = item.title != null;
              if (f === "description") item.showDescription = item.description != null;
              if (f === "badge") item.showBadge = item.badge != null;
              if (f === "buttonText") item.showButton = item.buttonText != null;
            }
            mark();
          });
        });

        bindColorPairs(card, (key, value) => {
          item[key] = value;
          mark();
        });

        card.querySelectorAll("[data-fit-role]").forEach((el) => {
          el.addEventListener("change", () => {
            item.image.fit = el.value;
            if (el.value === "cover") item.image.mode = "manual";
            mark();
            if (activeTab === "preview") renderPreview();
          });
        });

        const mountPos = (role, src, cfg, aspect) => {
          const host = card.querySelector(`[data-pos-host="${role}"]`);
          if (!host || !window.SelenaPositioner) return;
          if (!src) {
            host.innerHTML = "";
            return;
          }
          window.SelenaPositioner.mount(host, {
            src,
            config: cfg,
            aspect,
            title:
              role === "logo"
                ? "Logo · Görsel Konumlandırma"
                : role === "background"
                  ? "Arka plan · Görsel Konumlandırma"
                  : "Banner · Görsel Konumlandırma",
            onChange: () => {
              mark();
              if (activeTab === "preview") renderPreview();
            },
          });
        };
        const bannerSrc = item.bannerUrl || (item.displayMode === "image_only" ? item.backgroundUrl : "");
        const ratio =
          item.image.naturalWidth && item.image.naturalHeight
            ? `${item.image.naturalWidth} / ${item.image.naturalHeight}`
            : "16 / 9";
        mountPos("banner", bannerSrc || item.bannerUrl, item.image, ratio);
        mountPos("logo", item.logoUrl, item.logoImage, "1 / 1");
        mountPos("background", item.backgroundUrl, item.bgImage, "16 / 9");

        card.querySelectorAll("[data-up]").forEach((input) => {
          input.addEventListener("change", async () => {
            const key = input.getAttribute("data-up");
            const file = input.files?.[0];
            if (!file) return;
            await withBusy(async () => {
              try {
                toast("Görsel yükleniyor…", "warn");
                const { url, meta } = await uploadImage(file, `items/${item.id}`);
                item[key] = url;
                const targetCfg =
                  key === "logoUrl" ? item.logoImage : key === "backgroundUrl" ? item.bgImage : item.image;
                if (meta) {
                  targetCfg.naturalWidth = meta.originalWidth || meta.width;
                  targetCfg.naturalHeight = meta.originalHeight || meta.height;
                }
                if (key === "logoUrl") item.showLogo = true;
                mark();
                renderItems();
                toast(
                  `Görsel başarıyla yüklendi.${meta ? ` (${meta.originalWidth}×${meta.originalHeight} px)` : ""}`,
                  "ok"
                );
              } catch (err) {
                toast(err.message, "err");
              }
            });
          });
        });

        card.querySelectorAll("[data-clear]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const key = btn.getAttribute("data-clear");
            item[key] = null;
            if (key === "logoUrl") item.showLogo = false;
            mark();
            renderItems();
            toast("Görsel kaldırıldı.", "ok");
          });
        });

        card.querySelectorAll("[data-act]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const act = btn.getAttribute("data-act");
            if (act === "up") {
              CMS().reorderItem(draft, item.id, -1);
              mark();
              renderItems();
            } else if (act === "down") {
              CMS().reorderItem(draft, item.id, 1);
              mark();
              renderItems();
            } else if (act === "dup") {
              sec.items.push(
                CMS().normalizeItem({
                  ...CMS().clone(item),
                  id: CMS().uid("item"),
                  name: `${item.name} kopyası`,
                })
              );
              mark();
              renderItems();
              toast("Sponsor çoğaltıldı.", "ok");
            } else if (act === "toggle") {
              item.visible = !item.visible;
              mark();
              renderItems();
            } else if (act === "del") {
              if (!window.confirm("Bu sponsoru silmek istediğinizden emin misiniz?")) return;
              sec.items = sec.items.filter((x) => x.id !== item.id);
              mark();
              renderItems();
              toast("Sponsor silindi.", "ok");
            }
          });
        });

        card.addEventListener("dragstart", (e) => e.dataTransfer.setData("text/item-id", item.id));
        card.addEventListener("dragover", (e) => e.preventDefault());
        card.addEventListener("drop", (e) => {
          e.preventDefault();
          const fromId = e.dataTransfer.getData("text/item-id");
          if (!fromId || fromId === item.id) return;
          const from = sec.items.findIndex((x) => x.id === fromId);
          const to = sec.items.findIndex((x) => x.id === item.id);
          if (from < 0 || to < 0) return;
          const [moved] = sec.items.splice(from, 1);
          sec.items.splice(to, 0, moved);
          sec.items.forEach((x, i) => {
            x.sortOrder = (i + 1) * 10;
          });
          mark();
          renderItems();
        });

        root.appendChild(card);
      });
  };

  const socialRows = () => {
    if (!Array.isArray(draft.social) || !draft.social.length) {
      draft.social = CMS().normalizeSocial(CMS().DEFAULT_SOCIAL);
    }
    return draft.social;
  };

  const renderSocial = () => {
    const root = $("#social-list");
    if (!root) return;
    root.innerHTML = "";
    socialRows().forEach((row) => {
      const card = document.createElement("article");
      card.className = "cms-admin-card";
      card.innerHTML = `
        <div class="row">
          <div>
            <h3>${escapeHtml(row.handle || row.platform)}</h3>
            <p class="muted small">${escapeHtml(row.platform)} · ${row.visible ? "Aktif" : "Pasif"}</p>
          </div>
        </div>
        <div class="grid-2">
          <label>Hesap
            <input data-s="handle" type="text" value="${escapeAttr(row.handle)}">
          </label>
          <label>Platform
            <input data-s="platform" type="text" value="${escapeAttr(row.platform)}">
          </label>
          <label>Bağlantı
            <input data-s="url" type="url" value="${escapeAttr(row.url)}" placeholder="https://">
          </label>
          <label>Buton yazısı
            <input data-s="cta" type="text" value="${escapeAttr(row.cta)}">
          </label>
          <label>Açıklama
            <input data-s="description" type="text" value="${escapeAttr(row.description)}">
          </label>
          <label class="toggle tight"><input data-s="visible" type="checkbox" ${row.visible ? "checked" : ""}> Sitede görünür</label>
        </div>
      `;
      card.querySelectorAll("[data-s]").forEach((el) => {
        el.addEventListener("change", () => {
          const key = el.getAttribute("data-s");
          row[key] = el.type === "checkbox" ? el.checked : el.value;
          setDirty(true);
          renderSocial();
        });
      });
      root.appendChild(card);
    });
  };

  const renderPreview = () => {
    const frame = $("#preview-frame");
    frame.className = `preview-frame vp-${previewVp}`;
    refreshLivePreview();
  };

  const renderAll = () => {
    if (activeTab === "sections") renderSections();
    if (activeTab === "items") renderItems();
    if (activeTab === "social") renderSocial();
    if (activeTab === "preview") renderPreview();
  };

  const switchTab = (tab) => {
    activeTab = tab;
    $$(".tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
    $("#tab-sections").hidden = tab !== "sections";
    $("#tab-items").hidden = tab !== "items";
    $("#tab-social").hidden = tab !== "social";
    $("#tab-preview").hidden = tab !== "preview";
    renderAll();
  };

  const showAdmin = async () => {
    loginView.hidden = true;
    adminView.hidden = false;
    await loadDocs(ensureClient());
    renderAll();
  };

  const showLogin = () => {
    adminView.hidden = true;
    loginView.hidden = false;
  };

  const bind = () => {
    $$(".tab").forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.tab)));

    $("#btn-create-section")?.addEventListener("click", () => {
      const sec = CMS().defaultSection({
        name: "Yeni alan",
        layout: "grid",
        sortOrder: (draft.sections.length + 1) * 10,
        showSectionTitle: true,
      });
      draft.sections.push(sec);
      activeSectionId = sec.id;
      setDirty(true);
      renderSections();
      toast("Yeni alan oluşturuldu.", "ok");
    });

    $("#btn-add-item")?.addEventListener("click", () => {
      const sec = findSection(activeSectionId) || draft.sections[0];
      if (!sec) return toast("Önce bir alan oluşturun.", "err");
      activeSectionId = sec.id;
      sec.items.push(
        CMS().defaultItem({
          name: "Yeni sponsor",
          sortOrder: (sec.items.length + 1) * 10,
        })
      );
      setDirty(true);
      renderItems();
      toast("Sponsor başarıyla eklendi.", "ok");
    });

    $("#items-section-select")?.addEventListener("change", (e) => {
      activeSectionId = e.target.value;
      renderItems();
    });

    $$("[data-vp]").forEach((b) =>
      b.addEventListener("click", () => {
        previewVp = b.dataset.vp;
        $$("[data-vp]").forEach((x) => x.classList.toggle("on", x === b));
        renderPreview();
      })
    );

    window.addEventListener("message", (event) => {
      if (event.origin !== location.origin) return;
      if (event.data?.type === "selena-preview-ready") {
        previewReady = true;
        refreshLivePreview();
      }
      if (event.data?.type === "selena-preview-size") fitPreviewFrame(Number(event.data.height) || 0);
    });
    $("#preview-iframe")?.addEventListener("load", () => {
      previewReady = true;
      refreshLivePreview();
    });

    $("#btn-reset-image-pos")?.addEventListener("click", () => {
      draft.sections.forEach((s) =>
        s.items.forEach((it) => {
          it.image = window.SelenaImage.resetAll(it.image || {});
          it.logoImage = window.SelenaImage.resetAll(it.logoImage || { fit: "contain" });
          it.bgImage = window.SelenaImage.resetAll(it.bgImage || { fit: "cover" });
        })
      );
      setDirty(true);
      renderPreview();
      toast("Tüm görsel konumları sıfırlandı (taslak).", "warn");
    });

    $("#btn-save-draft")?.addEventListener("click", () =>
      withBusy(async () => {
        try {
          await saveDoc("published");
        } catch (err) {
          toast(err.message, "err");
        }
      })
    );

    $("#btn-publish")?.addEventListener("click", () =>
      withBusy(async () => {
        if (!window.confirm("Taslak yayınlansın mı? Ziyaretçiler yeni içeriği hemen görür.")) return;
        try {
          await saveDoc("published");
        } catch (err) {
          toast(err.message, "err");
        }
      })
    );

    $("#btn-discard")?.addEventListener("click", () =>
      withBusy(async () => {
        if (!window.confirm("Kaydedilmemiş değişiklikler iptal edilsin ve yayındaki sürüme dönülsün mü?")) return;
        try {
          const sb = ensureClient();
          await requireAdmin(sb);
          draft = CMS().clone(publishedSnapshot);
          const { DOC_DRAFT, packDocRow } = CMS();
          await sb.from("site_items").upsert(packDocRow(DOC_DRAFT, draft, { draft: true }), { onConflict: "id" });
          setDirty(false);
          renderAll();
          toast("Değişiklikler iptal edildi.", "ok");
        } catch (err) {
          toast(err.message, "err");
        }
      })
    );

    $("#btn-restore")?.addEventListener("click", () => {
      draft = CMS().clone(publishedSnapshot);
      setDirty(true);
      renderAll();
      toast("Yayınlanan sürüm taslağa alındı — kaydetmeyi unutmayın.", "warn");
    });

    $("#logout-btn")?.addEventListener("click", async () => {
      if (dirty && !window.confirm("Kaydedilmemiş değişiklikler var. Çıkmak istediğinizden emin misiniz?")) return;
      await ensureClient()?.auth.signOut();
      showLogin();
    });

    $("#login-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      loginError.hidden = true;
      const sb = ensureClient();
      if (!sb) return;
      const email = $("#email").value.trim();
      const password = $("#password").value;
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) {
        loginError.hidden = false;
        loginError.textContent = "Giriş başarısız. E-posta veya şifreyi kontrol edin.";
        return;
      }
      try {
        await requireAdmin(sb);
        await showAdmin();
      } catch (err) {
        await sb.auth.signOut();
        loginError.hidden = false;
        loginError.textContent = err.message;
      }
    });

    addEventListener("beforeunload", (e) => {
      if (!dirty) return;
      e.preventDefault();
      e.returnValue = "";
    });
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
      configHint.hidden = false;
      showLogin();
      bind();
      return;
    }
    bind();
    showLogin();
    const sb = ensureClient();
    if (!sb) return;
    try {
      const sessionResult = await Promise.race([
        sb.auth.getSession(),
        new Promise((resolve) => setTimeout(() => resolve({ data: {} }), 4000)),
      ]);
      if (sessionResult?.data?.session) {
        await requireAdmin(sb);
        await showAdmin();
      }
    } catch (_) {
      try { await sb.auth.signOut(); } catch (_) {}
      showLogin();
    }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
