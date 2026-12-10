(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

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
  let selectedItemId = null;
  let previewVp = "desktop";
  let toastTimer = 0;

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
    }, 4200);
  };

  const setDirty = (on) => {
    dirty = on;
    statusLine.textContent = on
      ? "Taslak · kaydedilmemiş değişiklikler var"
      : "Taslak · kaydedildi (yayın için Yayınla’ya basın)";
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

  const loadDocs = async (sb) => {
    const { DOC_PUBLISHED, DOC_DRAFT, parseDocRow, normalizeDoc } = CMS();
    const { data, error } = await sb
      .from("site_items")
      .select("id,image_url,updated_at,is_active")
      .in("id", [DOC_PUBLISHED, DOC_DRAFT]);
    if (error) throw new Error(`CMS okunamadı: ${error.message}`);
    const rows = data || [];
    const pub = parseDocRow(rows.find((r) => r.id === DOC_PUBLISHED));
    const dr = parseDocRow(rows.find((r) => r.id === DOC_DRAFT));
    publishedSnapshot = pub || normalizeDoc(window.__SELENA_CMS_SEED__);
    draft = CMS().clone(dr || publishedSnapshot);
    CMS().sortInPlace(draft);
    if (!activeSectionId && draft.sections[0]) activeSectionId = draft.sections[0].id;
    setDirty(Boolean(dr) && JSON.stringify(dr) !== JSON.stringify(publishedSnapshot));
  };

  const saveDoc = async (kind) => {
    const sb = ensureClient();
    if (!sb) return;
    await requireAdmin(sb);
    const { DOC_PUBLISHED, DOC_DRAFT, packDocRow, clone, sortInPlace } = CMS();
    sortInPlace(draft);
    draft.updatedAt = new Date().toISOString();
    const id = kind === "published" ? DOC_PUBLISHED : DOC_DRAFT;
    const payload = packDocRow(id, draft, { draft: kind !== "published" });
    // Keep logo/bg columns null for CMS docs
    payload.logo_url = null;
    payload.background_image_url = null;
    const { error } = await sb.from("site_items").upsert(payload, { onConflict: "id" });
    if (error) throw new Error(`Kayıt başarısız: ${error.message}`);

    if (kind === "published") {
      publishedSnapshot = clone(draft);
      // Clear draft row to match published
      const draftPayload = packDocRow(DOC_DRAFT, draft, { draft: true });
      draftPayload.logo_url = null;
      draftPayload.background_image_url = null;
      await sb.from("site_items").upsert(draftPayload, { onConflict: "id" });
      setDirty(false);
      toast("Yayınlandı. Public site yeni içeriği kullanacak.", "ok");
    } else {
      setDirty(false);
      toast("Taslak kaydedildi (henüz yayında değil).", "ok");
    }
    renderAll();
  };

  const uploadImage = async (file, folder) => {
    const sb = ensureClient();
    if (!sb) throw new Error("Supabase yok");
    await requireAdmin(sb);
    const prepared = await window.SelenaImage.prepareImageFile(file);
    const ext = (prepared.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
    const path = `${folder}/${Date.now()}.${ext}`;
    const { error } = await sb.storage.from("media").upload(path, prepared, {
      cacheControl: "60",
      upsert: true,
      contentType: prepared.type || "image/png",
    });
    if (error) throw new Error(`Yükleme başarısız: ${error.message}`);
    const { data } = sb.storage.from("media").getPublicUrl(path);
    if (!data?.publicUrl) throw new Error("Public URL alınamadı");
    const url = `${String(data.publicUrl).split("?")[0]}?v=${Date.now()}`;
    return { url, meta: prepared.__meta || null };
  };

  const confirmDanger = (msg) => window.confirm(msg);

  const findSection = (id) => draft.sections.find((s) => s.id === id);
  const findItem = (id) => {
    for (const s of draft.sections) {
      const it = s.items.find((x) => x.id === id);
      if (it) return { section: s, item: it };
    }
    return null;
  };

  /* ---------------- render sections tab ---------------- */
  const renderSections = () => {
    const root = $("#sections-list");
    root.innerHTML = "";
    CMS().sortInPlace(draft);
    draft.sections.forEach((sec) => {
      const card = document.createElement("article");
      card.className = "cms-admin-card";
      card.draggable = true;
      card.dataset.sectionId = sec.id;
      card.innerHTML = `
        <div class="row">
          <div>
            <h3>${escapeHtml(sec.name)}</h3>
            <p class="muted small">${escapeHtml(sec.layout)} · ${sec.items.length} öğe · ${sec.visible ? "görünür" : "gizli"}</p>
          </div>
          <div class="card-actions">
            <button type="button" class="btn soft" data-act="add-item">+ ADD SPONSOR</button>
            <button type="button" class="btn ghost" data-act="up">↑</button>
            <button type="button" class="btn ghost" data-act="down">↓</button>
            <button type="button" class="btn ghost" data-act="dup">Duplicate</button>
            <button type="button" class="btn ghost" data-act="toggle">${sec.visible ? "Hide" : "Show"}</button>
            <button type="button" class="btn danger" data-act="del">Delete</button>
          </div>
        </div>
        <div class="grid-2">
          <label>Bölüm adı<input data-f="name" type="text" value="${escapeAttr(sec.name)}"></label>
          <label>Açıklama<input data-f="description" type="text" value="${escapeAttr(sec.description || "")}"></label>
          <label>İkon<input data-f="icon" type="text" value="${escapeAttr(sec.icon || "")}"></label>
          <label>Layout
            <select data-f="layout">
              ${CMS().LAYOUTS.map((l) => `<option value="${l}" ${sec.layout === l ? "selected" : ""}>${l}</option>`).join("")}
            </select>
          </label>
          <label>Masaüstü kolon<input data-f="colsDesktop" type="number" min="1" max="8" value="${sec.colsDesktop}"></label>
          <label>Mobil kolon<input data-f="colsMobile" type="number" min="1" max="4" value="${sec.colsMobile}"></label>
          <label>Boşluk (px)<input data-f="gap" type="number" min="0" max="64" value="${sec.gap}"></label>
          <label>Accent color<input data-f="accent" type="text" value="${escapeAttr(sec.colors.accent || "")}" placeholder="#e8b4a0"></label>
          <label>Border color<input data-f="border" type="text" value="${escapeAttr(sec.colors.border || "")}"></label>
          <label>Background color<input data-f="background" type="text" value="${escapeAttr(sec.colors.background || "")}"></label>
        </div>
        <label class="toggle"><input data-f="showSectionTitle" type="checkbox" ${sec.showSectionTitle ? "checked" : ""}> Bölüm başlığını göster</label>
        <div class="row">
          <label>Bölüm arka plan görseli
            <input data-f="bgfile" type="file" accept="image/png,image/jpeg,image/webp,image/gif">
          </label>
          <button type="button" class="btn ghost" data-act="clear-bg" ${sec.backgroundImage ? "" : "hidden"}>Arka planı kaldır</button>
        </div>
        ${sec.backgroundImage ? `<img class="thumb" src="${escapeAttr(sec.backgroundImage)}" alt="">` : ""}
      `;

      card.querySelectorAll("[data-f]").forEach((el) => {
        const apply = async () => {
          const f = el.getAttribute("data-f");
          if (f === "bgfile") {
            const file = el.files?.[0];
            if (!file) return;
            try {
              const { url } = await uploadImage(file, `sections/${sec.id}`);
              sec.backgroundImage = url;
              setDirty(true);
              renderSections();
              toast("Bölüm görseli yüklendi", "ok");
            } catch (err) {
              toast(err.message, "err");
            }
            return;
          }
          if (f === "showSectionTitle") sec.showSectionTitle = el.checked;
          else if (f === "colsDesktop" || f === "colsMobile" || f === "gap") sec[f] = Number(el.value);
          else if (f === "accent" || f === "border" || f === "background") sec.colors[f] = el.value.trim();
          else if (f === "layout") sec.layout = el.value;
          else sec[f] = el.value;
          setDirty(true);
        };
        el.addEventListener(el.type === "file" ? "change" : "change", apply);
        if (el.tagName === "INPUT" && el.type === "text") el.addEventListener("input", () => setDirty(true));
      });

      card.querySelectorAll("[data-act]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const act = btn.getAttribute("data-act");
          if (act === "add-item") {
            const it = CMS().defaultItem({
              name: `${sec.name} sponsor`,
              sortOrder: (sec.items.length + 1) * 10,
              displayMode: sec.layout === "carousel" || sec.layout === "full_banner" ? "image_only" : "custom",
              showTitle: false,
              showButton: false,
            });
            sec.items.push(it);
            activeSectionId = sec.id;
            setDirty(true);
            switchTab("items");
            renderAll();
            toast("Sponsor eklendi", "ok");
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
              name: `${sec.name} kopya`,
              items: sec.items.map((it) => ({
                ...CMS().clone(it),
                id: CMS().uid("item"),
                name: `${it.name} kopya`,
              })),
            });
            draft.sections.push(copy);
            setDirty(true);
            renderSections();
          } else if (act === "toggle") {
            sec.visible = !sec.visible;
            setDirty(true);
            renderSections();
          } else if (act === "clear-bg") {
            sec.backgroundImage = null;
            setDirty(true);
            renderSections();
          } else if (act === "del") {
            if (!confirmDanger(`“${sec.name}” bölümü ve içindeki tüm sponsorlar silinsin mi?`)) return;
            draft.sections = draft.sections.filter((s) => s.id !== sec.id);
            if (activeSectionId === sec.id) activeSectionId = draft.sections[0]?.id || null;
            setDirty(true);
            renderAll();
          }
        });
      });

      // drag reorder sections
      card.addEventListener("dragstart", (e) => {
        e.dataTransfer.setData("text/section-id", sec.id);
      });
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

  /* ---------------- items tab ---------------- */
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
      root.innerHTML = `<p class="muted">Önce bir bölüm oluşturun.</p>`;
      return;
    }
    sec.items
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .forEach((item) => {
        const card = document.createElement("article");
        card.className = "cms-admin-card";
        card.draggable = true;
        card.dataset.itemId = item.id;
        const nw = item.image?.naturalWidth;
        const nh = item.image?.naturalHeight;
        card.innerHTML = `
          <div class="row">
            <div>
              <h3>${escapeHtml(item.name)}</h3>
              <p class="muted small">${escapeHtml(item.displayMode)} · ${item.visible ? "görünür" : "gizli"}</p>
              <p class="dim-chip">${nw && nh ? `Orijinal görsel: <strong>${nw}×${nh} px</strong>` : "Görsel boyutu: henüz yok"}</p>
            </div>
            <div class="card-actions">
              <button type="button" class="btn ghost" data-act="up">↑</button>
              <button type="button" class="btn ghost" data-act="down">↓</button>
              <button type="button" class="btn ghost" data-act="dup">Duplicate</button>
              <button type="button" class="btn ghost" data-act="toggle">${item.visible ? "Hide" : "Show"}</button>
              <button type="button" class="btn danger" data-act="del">Delete</button>
            </div>
          </div>
          <div class="grid-2">
            <label>Sponsor adı<input data-f="name" type="text" value="${escapeAttr(item.name)}"></label>
            <label>Görünüm modu
              <select data-f="displayMode">
                <option value="image_only" ${item.displayMode === "image_only" ? "selected" : ""}>IMAGE ONLY</option>
                <option value="custom" ${item.displayMode === "custom" ? "selected" : ""}>CUSTOM CONTENT</option>
              </select>
            </label>
            <label>Başlık<input data-f="title" type="text" value="${escapeAttr(item.title ?? "")}" placeholder="Boş = yok"></label>
            <label>Açıklama<input data-f="description" type="text" value="${escapeAttr(item.description ?? "")}" placeholder="Boş = yok"></label>
            <label>İkinci açıklama<input data-f="secondary" type="text" value="${escapeAttr(item.secondary ?? "")}"></label>
            <label>Rozet<input data-f="badge" type="text" value="${escapeAttr(item.badge ?? "")}"></label>
            <label>Buton yazısı<input data-f="buttonText" type="text" value="${escapeAttr(item.buttonText ?? "")}" placeholder="Boş = buton yok"></label>
            <label>URL<input data-f="url" type="url" value="${escapeAttr(item.url ?? "")}" placeholder="https://"></label>
            <label>Border color<input data-f="borderColor" type="text" value="${escapeAttr(item.borderColor ?? "")}"></label>
            <label>Background color<input data-f="backgroundColor" type="text" value="${escapeAttr(item.backgroundColor ?? "")}"></label>
            <label>Text color<input data-f="textColor" type="text" value="${escapeAttr(item.textColor ?? "")}"></label>
            <label>Overlay opacity (0-1)<input data-f="overlayOpacity" type="number" min="0" max="1" step="0.05" value="${item.overlayOpacity ?? 0}"></label>
            <label>Bölüme taşı
              <select data-f="moveTo">
                ${draft.sections.map((s) => `<option value="${escapeAttr(s.id)}" ${s.id === sec.id ? "selected" : ""}>${escapeHtml(s.name)}</option>`).join("")}
              </select>
            </label>
          </div>
          <div class="checks">
            <label class="toggle"><input data-f="showLogo" type="checkbox" ${item.showLogo ? "checked" : ""}> Logo</label>
            <label class="toggle"><input data-f="showTitle" type="checkbox" ${item.showTitle ? "checked" : ""}> Başlık</label>
            <label class="toggle"><input data-f="showDescription" type="checkbox" ${item.showDescription ? "checked" : ""}> Açıklama</label>
            <label class="toggle"><input data-f="showBadge" type="checkbox" ${item.showBadge ? "checked" : ""}> Rozet</label>
            <label class="toggle"><input data-f="showButton" type="checkbox" ${item.showButton ? "checked" : ""}> Buton</label>
            <label class="toggle"><input data-f="visible" type="checkbox" ${item.visible ? "checked" : ""}> Görünür</label>
          </div>
          <div class="grid-3">
            <div>
              <p class="drop-title">Banner / ana görsel</p>
              ${item.bannerUrl ? `<img class="thumb" src="${escapeAttr(item.bannerUrl)}" alt="">` : `<div class="preview-frame empty">Banner yok</div>`}
              <input data-up="bannerUrl" type="file" accept="image/png,image/jpeg,image/webp,image/gif">
              <button type="button" class="btn ghost" data-clear="bannerUrl" ${item.bannerUrl ? "" : "hidden"}>Kaldır</button>
            </div>
            <div>
              <p class="drop-title">Logo</p>
              ${item.logoUrl ? `<img class="thumb" src="${escapeAttr(item.logoUrl)}" alt="">` : `<div class="preview-frame empty">Logo yok</div>`}
              <input data-up="logoUrl" type="file" accept="image/png,image/jpeg,image/webp,image/gif">
              <button type="button" class="btn ghost" data-clear="logoUrl" ${item.logoUrl ? "" : "hidden"}>Kaldır</button>
            </div>
            <div>
              <p class="drop-title">Arka plan</p>
              ${item.backgroundUrl ? `<img class="thumb" src="${escapeAttr(item.backgroundUrl)}" alt="">` : `<div class="preview-frame empty">Arka plan yok</div>`}
              <input data-up="backgroundUrl" type="file" accept="image/png,image/jpeg,image/webp,image/gif">
              <button type="button" class="btn ghost" data-clear="backgroundUrl" ${item.backgroundUrl ? "" : "hidden"}>Kaldır</button>
            </div>
          </div>
          <details>
            <summary>Gelişmiş görsel ayarları</summary>
            <div class="grid-3" style="margin-top:10px">
              <label>Fit
                <select data-img="fit">
                  <option value="auto" ${item.image.fit === "auto" ? "selected" : ""}>Auto Fit</option>
                  <option value="contain" ${item.image.fit === "contain" ? "selected" : ""}>Contain</option>
                  <option value="cover" ${item.image.fit === "cover" ? "selected" : ""}>Cover (kırpabilir)</option>
                </select>
              </label>
              <label>Scale<input data-img="scale" type="number" min="0.2" max="3" step="0.05" value="${item.image.scale ?? 1}"></label>
              <label>Padding<input data-img="padding" type="number" min="0" max="80" value="${item.image.padding ?? 0}"></label>
              <label>Radius<input data-img="radius" type="number" min="0" max="40" value="${item.image.radius ?? 0}"></label>
              <label>Yatay %<input data-img="positionX" type="number" min="0" max="100" value="${item.image.positionX ?? 50}"></label>
              <label>Dikey %<input data-img="positionY" type="number" min="0" max="100" value="${item.image.positionY ?? 50}"></label>
              <label>Custom aspect<input data-img="aspectRatio" type="text" value="${escapeAttr(item.image.aspectRatio ?? "")}" placeholder="16/9"></label>
              <label>Custom width<input data-img="width" type="text" value="${escapeAttr(item.image.width ?? "")}"></label>
              <label>Custom height<input data-img="height" type="text" value="${escapeAttr(item.image.height ?? "")}"></label>
            </div>
            <button type="button" class="btn ghost" data-act="reset-img" style="margin-top:8px">Reset Image Position</button>
          </details>
        `;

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
                toast("Sponsor taşındı", "ok");
              }
              return;
            }
            if (el.type === "checkbox") item[f] = el.checked;
            else if (f === "overlayOpacity") item.overlayOpacity = Number(el.value);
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
            } else if (["title", "description", "secondary", "badge", "buttonText", "url", "borderColor", "backgroundColor", "textColor", "name"].includes(f)) {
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

        card.querySelectorAll("[data-img]").forEach((el) => {
          el.addEventListener("change", () => {
            const f = el.getAttribute("data-img");
            let v = el.value;
            if (["scale", "padding", "radius", "positionX", "positionY"].includes(f)) v = Number(v);
            else if (v.trim() === "") v = null;
            item.image[f] = v;
            mark();
          });
        });

        card.querySelectorAll("[data-up]").forEach((input) => {
          input.addEventListener("change", async () => {
            const key = input.getAttribute("data-up");
            const file = input.files?.[0];
            if (!file) return;
            try {
              toast("Görsel hazırlanıyor…", "warn");
              const { url, meta } = await uploadImage(file, `items/${item.id}`);
              item[key] = url;
              if (meta) {
                item.image.naturalWidth = meta.originalWidth || meta.width;
                item.image.naturalHeight = meta.originalHeight || meta.height;
              }
              if (key === "logoUrl") item.showLogo = true;
              mark();
              renderItems();
              toast(`Yüklendi${meta ? ` · ${meta.originalWidth}×${meta.originalHeight} px` : ""}`, "ok");
            } catch (err) {
              toast(err.message, "err");
            }
          });
        });

        card.querySelectorAll("[data-clear]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const key = btn.getAttribute("data-clear");
            item[key] = null;
            if (key === "logoUrl") item.showLogo = false;
            mark();
            renderItems();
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
              const copy = CMS().normalizeItem({
                ...CMS().clone(item),
                id: CMS().uid("item"),
                name: `${item.name} kopya`,
              });
              sec.items.push(copy);
              mark();
              renderItems();
            } else if (act === "toggle") {
              item.visible = !item.visible;
              mark();
              renderItems();
            } else if (act === "reset-img") {
              item.image.positionX = 50;
              item.image.positionY = 50;
              item.image.scale = 1;
              item.image.padding = 0;
              mark();
              renderItems();
              toast("Görsel konumu sıfırlandı", "ok");
            } else if (act === "del") {
              if (!confirmDanger(`“${item.name}” silinsin mi?`)) return;
              sec.items = sec.items.filter((x) => x.id !== item.id);
              mark();
              renderItems();
            }
          });
        });

        card.addEventListener("dragstart", (e) => {
          e.dataTransfer.setData("text/item-id", item.id);
          selectedItemId = item.id;
        });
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

  const renderPreview = () => {
    const frame = $("#preview-frame");
    frame.className = `preview-frame vp-${previewVp}`;
    window.SelenaRender.renderDocument(draft, $("#preview-mount"));
  };

  const renderAll = () => {
    if (activeTab === "sections") renderSections();
    if (activeTab === "items") renderItems();
    if (activeTab === "preview") renderPreview();
  };

  const switchTab = (tab) => {
    activeTab = tab;
    $$(".tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
    $("#tab-sections").hidden = tab !== "sections";
    $("#tab-items").hidden = tab !== "items";
    $("#tab-preview").hidden = tab !== "preview";
    renderAll();
  };

  const showAdmin = async () => {
    loginView.hidden = true;
    adminView.hidden = false;
    const sb = ensureClient();
    await loadDocs(sb);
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
        name: "Yeni bölüm",
        layout: "grid",
        sortOrder: (draft.sections.length + 1) * 10,
        showSectionTitle: true,
      });
      draft.sections.push(sec);
      activeSectionId = sec.id;
      setDirty(true);
      renderSections();
      toast("Bölüm oluşturuldu", "ok");
    });
    $("#btn-add-item")?.addEventListener("click", () => {
      const sec = findSection(activeSectionId) || draft.sections[0];
      if (!sec) return toast("Önce bölüm oluşturun", "err");
      activeSectionId = sec.id;
      sec.items.push(
        CMS().defaultItem({
          name: "Yeni sponsor",
          sortOrder: (sec.items.length + 1) * 10,
        })
      );
      setDirty(true);
      renderItems();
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
    $("#btn-reset-image-pos")?.addEventListener("click", () => {
      draft.sections.forEach((s) =>
        s.items.forEach((it) => {
          it.image.positionX = 50;
          it.image.positionY = 50;
          it.image.scale = 1;
        })
      );
      setDirty(true);
      renderPreview();
      toast("Tüm görsel konumları sıfırlandı (taslak)", "warn");
    });
    $("#btn-save-draft")?.addEventListener("click", async () => {
      try {
        await saveDoc("draft");
      } catch (err) {
        toast(err.message, "err");
      }
    });
    $("#btn-publish")?.addEventListener("click", async () => {
      if (!confirmDanger("Taslak yayınlansın mı? Public site hemen güncellenir.")) return;
      try {
        await saveDoc("published");
      } catch (err) {
        toast(err.message, "err");
      }
    });
    $("#btn-discard")?.addEventListener("click", async () => {
      if (!confirmDanger("Kayıtlı taslak silinip yayındaki sürüme dönülsün mü?")) return;
      try {
        const sb = ensureClient();
        await requireAdmin(sb);
        draft = CMS().clone(publishedSnapshot);
        const { DOC_DRAFT, packDocRow } = CMS();
        await sb.from("site_items").upsert(packDocRow(DOC_DRAFT, draft, { draft: true }), { onConflict: "id" });
        setDirty(false);
        renderAll();
        toast("Taslak yayındaki sürüme alındı", "ok");
      } catch (err) {
        toast(err.message, "err");
      }
    });
    $("#btn-restore")?.addEventListener("click", () => {
      draft = CMS().clone(publishedSnapshot);
      setDirty(true);
      renderAll();
      toast("Yayınlanan sürüm taslağa kopyalandı — kaydetmeyi unutmayın", "warn");
    });
    $("#logout-btn")?.addEventListener("click", async () => {
      const sb = ensureClient();
      if (dirty && !confirmDanger("Kaydedilmemiş değişiklikler var. Çıkılsın mı?")) return;
      await sb?.auth.signOut();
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
        loginError.textContent = error.message || "Giriş başarısız";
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
    const sb = ensureClient();
    const { data } = await sb.auth.getSession();
    if (data?.session) {
      try {
        await requireAdmin(sb);
        await showAdmin();
        return;
      } catch (_) {
        await sb.auth.signOut();
      }
    }
    showLogin();
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
