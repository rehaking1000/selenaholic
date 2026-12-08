const $ = (id) => document.getElementById(id);
let approvalToken = null;

async function api(path, opts = {}) {
  const res = await fetch(path, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
    ...opts,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function renderSnap(snap) {
  if (!snap) return;
  $("statusPill").textContent = snap.status || "—";
  $("statusPill").classList.toggle("live", snap.status === "live" && snap.mediaVerified);
  $("snap").textContent = JSON.stringify(snap, null, 2);
  const link = snap.viewingLink || snap.fallbackViewingLink;
  $("viewLink").innerHTML = link
    ? `İzleme: <a href="${link}" target="_blank" rel="noopener">${link}</a>`
    : "";
}

async function refresh() {
  const data = await api("/api/status");
  if (!data.authenticated) {
    $("loginGate").hidden = false;
    $("appGate").hidden = true;
    return;
  }
  $("loginGate").hidden = true;
  $("appGate").hidden = false;
  renderSnap(data.broadcast);
  $("credStatus").textContent = JSON.stringify(data.credentials, null, 2);
  if (data.config) {
    $("engine").value = data.config.engine || "obs";
    $("captureMode").value = data.config.captureMode || "monitor";
    $("monitorIndex").value = data.config.monitorIndex ?? 0;
    $("windowTitle").value = data.config.windowTitle || "";
    $("directUrl").value = data.config.directInputUrl || "";
    $("audioDevice").value = data.config.audioDevice || "";
    $("peer").value = data.config.peer || "";
    $("title").value = data.config.title || "";
    if (data.broadcast?.approval?.approved) {
      approvalToken = data.broadcast.approval.token;
      $("previewBox").textContent = JSON.stringify(data.broadcast.approval, null, 2);
    }
  }
}

$("btnLogin").onclick = async () => {
  try {
    await api("/api/login", {
      method: "POST",
      body: JSON.stringify({ secret: $("panelSecret").value }),
    });
    $("loginErr").textContent = "";
    await refresh();
  } catch (err) {
    $("loginErr").textContent = err.message;
  }
};

$("btnLogout").onclick = async () => {
  await api("/api/logout", { method: "POST", body: "{}" });
  approvalToken = null;
  await refresh();
};

$("btnSources").onclick = async () => {
  try {
    const data = await api("/api/sources");
    const sel = $("sourceSelect");
    sel.innerHTML = "";
    for (const s of data.sources || []) {
      const opt = document.createElement("option");
      opt.value = s.id;
      opt.textContent = s.label;
      opt.dataset.kind = s.kind;
      if (s.monitorIndex != null) opt.dataset.monitorIndex = s.monitorIndex;
      sel.appendChild(opt);
    }
  } catch (err) {
    alert(err.message);
  }
};

$("sourceSelect").onchange = () => {
  const opt = $("sourceSelect").selectedOptions[0];
  if (!opt) return;
  if (opt.dataset.kind === "monitor") {
    $("captureMode").value = "monitor";
    $("monitorIndex").value = opt.dataset.monitorIndex || "0";
  } else if (opt.dataset.kind === "window") {
    $("captureMode").value = "window";
  }
};

$("btnPreview").onclick = async () => {
  try {
    await api("/api/settings/capture", {
      method: "POST",
      body: JSON.stringify({
        engine: $("engine").value,
        captureMode: $("captureMode").value,
        monitorIndex: Number($("monitorIndex").value || 0),
        windowTitle: $("windowTitle").value,
        directInputUrl: $("directUrl").value,
        audioDevice: $("audioDevice").value,
        title: $("title").value,
      }),
    });
    const data = await api("/api/preview", {
      method: "POST",
      body: JSON.stringify({
        engine: $("engine").value,
        captureMode: $("captureMode").value,
        monitorIndex: Number($("monitorIndex").value || 0),
        windowTitle: $("windowTitle").value,
        audioDevice: $("audioDevice").value,
      }),
    });
    approvalToken = data.preview.token;
    $("previewBox").textContent = JSON.stringify(data.preview, null, 2);
  } catch (err) {
    alert(err.message);
  }
};

$("btnApprove").onclick = async () => {
  try {
    if (!approvalToken) throw new Error("Önce önizleme oluşturun.");
    const data = await api("/api/preview/approve", {
      method: "POST",
      body: JSON.stringify({ token: approvalToken }),
    });
    approvalToken = data.token;
    $("previewBox").textContent = "ONAYLANDI\n" + JSON.stringify(data, null, 2);
  } catch (err) {
    alert(err.message);
  }
};

$("btnStart").onclick = async () => {
  try {
    const data = await api("/api/broadcast/start", {
      method: "POST",
      body: JSON.stringify({
        engine: $("engine").value,
        title: $("title").value || undefined,
        approvalToken,
      }),
    });
    renderSnap(data.broadcast);
    approvalToken = null;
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
    alert("Kaydedildi. Allowlist boşsa bot fail-closed kalır.");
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
  $("loginErr").textContent = err.message;
});
setInterval(() => refresh().catch(() => {}), 5000);
