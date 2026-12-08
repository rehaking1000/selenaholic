const $ = (id) => document.getElementById(id);

async function api(path, opts = {}) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
    ...opts,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function renderSnap(snap) {
  $("statusPill").textContent = snap.status || "—";
  $("statusPill").classList.toggle("live", snap.status === "live");
  $("snap").textContent = JSON.stringify(snap, null, 2);
  if (snap.viewingLink) {
    $("viewLink").innerHTML = `İzleme: <a href="${snap.viewingLink}" target="_blank" rel="noopener">${snap.viewingLink}</a>`;
  } else {
    $("viewLink").textContent = "";
  }
}

async function refresh() {
  const data = await api("/api/status");
  renderSnap(data.broadcast);
  $("credStatus").textContent = JSON.stringify(data.credentials, null, 2);
  if (data.config) {
    $("engine").value = data.config.engine || "obs";
    $("captureMode").value = data.config.captureMode || "monitor";
    $("monitorIndex").value = data.config.monitorIndex ?? 0;
    $("windowTitle").value = data.config.windowTitle || "";
    $("directUrl").value = data.config.directInputUrl || "";
    $("peer").value = data.config.peer || "";
    $("title").value = data.config.title || "";
  }
}

$("btnStart").onclick = async () => {
  try {
    const data = await api("/api/broadcast/start", {
      method: "POST",
      body: JSON.stringify({
        engine: $("engine").value,
        title: $("title").value || undefined,
      }),
    });
    renderSnap(data.broadcast);
  } catch (err) {
    alert(err.message);
  }
};

$("btnStop").onclick = async () => {
  try {
    const data = await api("/api/broadcast/stop", { method: "POST", body: "{}" });
    renderSnap(data.broadcast);
  } catch (err) {
    alert(err.message);
  }
};

$("btnSaveCapture").onclick = async () => {
  try {
    await api("/api/settings/capture", {
      method: "POST",
      body: JSON.stringify({
        captureMode: $("captureMode").value,
        monitorIndex: Number($("monitorIndex").value || 0),
        windowTitle: $("windowTitle").value,
        directInputUrl: $("directUrl").value,
        engine: $("engine").value,
        title: $("title").value,
      }),
    });
    await refresh();
    alert("Yakalama ayarı kaydedildi.");
  } catch (err) {
    alert(err.message);
  }
};

$("btnSaveCreds").onclick = async () => {
  try {
    await api("/api/credentials", {
      method: "POST",
      body: JSON.stringify({
        apiId: $("apiId").value,
        apiHash: $("apiHash").value,
        botToken: $("botToken").value,
        peer: $("peer").value,
        session: $("session").value,
        allowedUserIds: $("allowed").value,
      }),
    });
    await refresh();
    alert("Kimlik bilgileri şifreli kaydedildi. Bot/MTProto için uygulamayı yeniden başlatın.");
  } catch (err) {
    alert(err.message);
  }
};

$("btnSendCode").onclick = async () => {
  try {
    const data = await api("/api/mtproto/send-code", {
      method: "POST",
      body: JSON.stringify({
        phone: $("phone").value,
        apiId: $("apiId").value,
        apiHash: $("apiHash").value,
      }),
    });
    $("loginLog").textContent = JSON.stringify(data, null, 2);
  } catch (err) {
    $("loginLog").textContent = err.message;
  }
};

$("btnConfirmLogin").onclick = async () => {
  try {
    const data = await api("/api/mtproto/confirm", {
      method: "POST",
      body: JSON.stringify({
        phoneCode: $("phoneCode").value,
        password: $("password2fa").value,
        peer: $("peer").value,
        botToken: $("botToken").value,
      }),
    });
    $("loginLog").textContent = JSON.stringify(data, null, 2);
    await refresh();
  } catch (err) {
    $("loginLog").textContent = err.message;
  }
};

refresh().catch((err) => {
  $("snap").textContent = err.message;
});
setInterval(() => refresh().catch(() => {}), 4000);
