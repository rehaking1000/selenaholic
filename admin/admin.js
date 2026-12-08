(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const loginView = $("#login-view");
  const adminView = $("#admin-view");
  const listEl = $("#list");
  const statusEl = $("#status");
  const loginError = $("#login-error");
  const configHint = $("#config-hint");

  let supabaseUrl = "";
  let supabaseAnonKey = "";
  let configured = false;
  let client = null;
  let items = [];
  let pendingFiles = {};

  const setStatus = (msg, kind = "") => {
    statusEl.textContent = msg || "";
    statusEl.className = "status" + (kind ? " " + kind : "");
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
    if (!client) client = window.supabase.createClient(supabaseUrl, supabaseAnonKey);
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

  const renderList = () => {
    listEl.innerHTML = "";
    items.forEach((item) => {
      const hasImage = item.section !== "community" || Boolean(item.image_url);
      const card = document.createElement("article");
      card.className = "card" + (hasImage ? "" : " no-img");
      card.dataset.id = item.id;

      let thumbHtml = "";
      if (hasImage || item.image_url) {
        if (item.image_url) {
          thumbHtml = `<img class="thumb" src="${escapeAttr(item.image_url)}" alt="">`;
        } else {
          thumbHtml = `<div class="thumb ph">Görsel yok</div>`;
        }
      }

      card.innerHTML = `
        ${thumbHtml}
        <div class="meta">
          <h2>${escapeHtml(item.label)}</h2>
          <label>Bağlantı URL
            <input type="url" data-field="url" value="${escapeAttr(item.url || "")}" placeholder="https://">
          </label>
          <label>Başlık
            <input type="text" data-field="title" value="${escapeAttr(item.title || "")}">
          </label>
          <label>Alt metin
            <input type="text" data-field="subtitle" value="${escapeAttr(item.subtitle || "")}">
          </label>
          <label>Görsel yükle
            <input type="file" accept="image/*" data-file>
          </label>
          <label class="toggle">
            <input type="checkbox" data-field="is_active" ${item.is_active ? "checked" : ""}>
            Aktif
          </label>
        </div>
      `;

      const fileInput = card.querySelector("[data-file]");
      fileInput?.addEventListener("change", () => {
        const file = fileInput.files?.[0];
        if (!file) return;
        const okType = /^image\/(jpeg|png|webp|gif)$/i.test(file.type);
        const okSize = file.size <= 5242880;
        if (!okType || !okSize) {
          fileInput.value = "";
          setStatus(!okType ? "Yalnızca JPG, PNG, WEBP veya GIF yükleyin." : "Dosya en fazla 5 MB olabilir.", "err");
          return;
        }
        pendingFiles[item.id] = file;
        const preview = card.querySelector(".thumb");
        const urlObj = URL.createObjectURL(file);
        if (preview && preview.tagName === "IMG") {
          preview.src = urlObj;
        } else if (preview) {
          const img = document.createElement("img");
          img.className = "thumb";
          img.src = urlObj;
          img.alt = "";
          preview.replaceWith(img);
        } else {
          const img = document.createElement("img");
          img.className = "thumb";
          img.src = urlObj;
          img.alt = "";
          card.classList.remove("no-img");
          card.insertBefore(img, card.firstChild);
        }
      });

      listEl.appendChild(card);
    });
  };

  const readFormIntoItems = () => {
    [...listEl.querySelectorAll(".card")].forEach((card) => {
      const id = card.dataset.id;
      const item = items.find((x) => x.id === id);
      if (!item) return;
      item.url = card.querySelector('[data-field="url"]').value.trim();
      item.title = card.querySelector('[data-field="title"]').value.trim();
      item.subtitle = card.querySelector('[data-field="subtitle"]').value.trim();
      item.is_active = card.querySelector('[data-field="is_active"]').checked;
    });
  };

  const loadItems = async (sb) => {
    const { data, error } = await sb.from("site_items").select("*").order("sort_order", { ascending: true });
    if (error) throw error;
    items = data || [];
    pendingFiles = {};
    renderList();
    setStatus(`${items.length} içerik yüklendi.`);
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
    return data.publicUrl;
  };

  const saveAll = async () => {
    const sb = ensureClient();
    if (!sb) return;
    const saveBtns = [$("#save-btn"), $("#save-btn-mobile")];
    saveBtns.forEach((b) => (b.disabled = true));
    setStatus("Kaydediliyor…");
    try {
      await requireAdmin(sb);
      readFormIntoItems();

      for (const id of Object.keys(pendingFiles)) {
        const file = pendingFiles[id];
        const publicUrl = await uploadFile(sb, id, file);
        const item = items.find((x) => x.id === id);
        if (item) item.image_url = publicUrl;
      }
      pendingFiles = {};

      const payload = items.map((item) => ({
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
      }));

      const { error } = await sb.from("site_items").upsert(payload, { onConflict: "id" });
      if (error) throw error;
      renderList();
      setStatus("Kaydedildi.", "ok");
    } catch (err) {
      console.error(err);
      setStatus(err.message || "Kayıt başarısız.", "err");
    } finally {
      saveBtns.forEach((b) => (b.disabled = false));
    }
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
    setStatus("");
    showLogin();
  });

  $("#save-btn").addEventListener("click", saveAll);
  $("#save-btn-mobile").addEventListener("click", saveAll);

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
