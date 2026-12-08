#!/usr/bin/env node
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { loadConfig, validateConfig, maskSecret, ROOT } from "./config.js";
import { redactStreamKey } from "./rtmp.js";
import {
  createObsClient,
  connectObs,
  disconnectObs,
  getObsIdentity,
  getStreamStatus,
  listScenes,
} from "./obs-client.js";
import { getMe, looksLikeBotToken } from "./telegram.js";

function line(ok, label, detail = "") {
  const mark = ok === true ? "OK" : ok === "skip" ? "--" : "!!";
  const extra = detail ? ` — ${detail}` : "";
  console.log(`[${mark}] ${label}${extra}`);
}

function checkTcp(host, port, timeoutMs = 2000) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    let done = false;
    const finish = (result) => {
      if (done) return;
      done = true;
      try {
        socket.destroy();
      } catch {
        /* ignore */
      }
      resolve(result);
    };
    socket.setTimeout(timeoutMs);
    socket.on("connect", () => finish({ ok: true }));
    socket.on("timeout", () => finish({ ok: false, error: "zaman aşımı" }));
    socket.on("error", (err) =>
      finish({ ok: false, error: err.message || String(err) })
    );
  });
}

async function main() {
  console.log("=== Selena OBS ↔ Telegram Tanı ===");
  console.log(`Kök dizin: ${ROOT}`);
  console.log(`Node: ${process.version}`);
  console.log(`Platform: ${process.platform} ${process.arch}`);
  console.log("");

  const results = { ok: true, cloudSafe: true, windowsOnlyPending: [] };

  // Files
  const required = [
    "package.json",
    "src/index.js",
    "src/diagnose.js",
    "config/default.json",
    ".env.example",
    "setup.bat",
    "start.bat",
    "diagnose.bat",
    "KURULUM.md",
  ];
  for (const rel of required) {
    const exists = fs.existsSync(path.join(ROOT, rel));
    line(exists, `Dosya: ${rel}`);
    if (!exists) results.ok = false;
  }

  const envExists = fs.existsSync(path.join(ROOT, ".env"));
  line(envExists ? true : "skip", ".env", envExists ? "bulundu" : "yok (örnek: .env.example)");

  const nodeModules = fs.existsSync(path.join(ROOT, "node_modules", "obs-websocket-js"));
  line(nodeModules, "Bağımlılık: obs-websocket-js", nodeModules ? "yüklü" : "setup.bat / npm install çalıştırın");
  if (!nodeModules) results.ok = false;

  const cfg = loadConfig();
  const validation = validateConfig(cfg);
  for (const w of validation.warnings) line("skip", "Uyarı", w);
  for (const e of validation.errors) {
    line(false, "Yapılandırma hatası", e);
    results.ok = false;
  }
  if (validation.ok) line(true, "Yapılandırma doğrulaması");

  console.log("");
  console.log("--- Gizli değer özetleri (tam değer yazılmaz) ---");
  console.log(`OBS host:port = ${cfg.obs.host}:${cfg.obs.port}`);
  console.log(`OBS password  = ${maskSecret(cfg.obs.password)}`);
  console.log(`RTMP server   = ${cfg.telegram.rtmpServer || "(boş)"}`);
  console.log(`RTMP key      = ${redactStreamKey(cfg.telegram.streamKey)}`);
  console.log(`Bot token     = ${maskSecret(cfg.telegram.botToken, 6)}`);
  console.log(`Chat id       = ${cfg.telegram.chatId || "(boş)"}`);

  console.log("");
  console.log("--- Ağ / OBS (Windows makinede anlamlı) ---");
  const tcp = await checkTcp(cfg.obs.host, cfg.obs.port);
  if (tcp.ok) {
    line(true, `TCP ${cfg.obs.host}:${cfg.obs.port}`);
  } else {
    line(false, `TCP ${cfg.obs.host}:${cfg.obs.port}`, tcp.error);
    results.windowsOnlyPending.push(
      "OBS WebSocket portuna bağlanılamadı. Windows'ta OBS açık ve WebSocket etkin olmalı."
    );
    // Not a hard failure for cloud: expected
    if (process.platform !== "win32") {
      line(
        "skip",
        "Bulut notu",
        "Linux/cloud ortamında yerel OBS yok; bu başarısızlık beklenen bir durum."
      );
      results.cloudSafe = true;
    } else {
      results.ok = false;
    }
  }

  if (tcp.ok && nodeModules) {
    const obs = createObsClient();
    const conn = await connectObs(obs, cfg);
    if (conn.ok) {
      line(true, "OBS WebSocket bağlantısı", conn.url);
      try {
        const id = await getObsIdentity(obs);
        line(
          true,
          "OBS sürümü",
          `${id.obsVersion} / ws ${id.websocketVersion} / ${id.platformDescription || id.platform}`
        );
        const scenes = await listScenes(obs);
        line(
          true,
          "Sahneler",
          `${scenes.scenes.length} adet; aktif: ${scenes.currentProgramSceneName}`
        );
        const stream = await getStreamStatus(obs);
        line(
          true,
          "Yayın durumu",
          stream.active ? `canlı (${stream.timecode})` : "kapalı"
        );
      } catch (err) {
        line(false, "OBS sorgu hatası", err.message || String(err));
        results.ok = false;
      } finally {
        await disconnectObs(obs);
      }
    } else {
      line(false, "OBS WebSocket", conn.error);
      results.windowsOnlyPending.push(
        "OBS WebSocket kimlik doğrulama/bağlantı başarısız. Şifre ve portu kontrol edin."
      );
      if (process.platform === "win32") results.ok = false;
    }
  } else if (!tcp.ok) {
    results.windowsOnlyPending.push(
      "OBS bağlantısı ve sahne/yayın durumu Windows'ta tekrar test edilmeli."
    );
  }

  console.log("");
  console.log("--- Telegram bot (isteğe bağlı bildirim) ---");
  const token = String(cfg.telegram.botToken || "").trim();
  if (!token) {
    line("skip", "Bot token yok", "bildirim atlanır");
  } else if (!looksLikeBotToken(token)) {
    line(false, "Bot token formatı");
    results.ok = false;
  } else {
    try {
      const me = await getMe(token);
      if (me.ok) {
        line(true, "Bot getMe", `@${me.bot.username}`);
      } else {
        line(false, "Bot getMe", me.error);
        results.windowsOnlyPending.push(
          "Telegram bot token geçersiz veya ağ engelli; Windows'ta tekrar deneyin."
        );
        // Network may be restricted in cloud; don't fail cloud hard if egress blocks Telegram
        if (process.platform === "win32") results.ok = false;
      }
    } catch (err) {
      line(false, "Bot getMe ağ hatası", err.message || String(err));
      results.windowsOnlyPending.push(
        "Telegram API'ye çıkış yok veya hata var; Windows'ta doğrulayın."
      );
    }
  }

  console.log("");
  console.log("--- Doğrulanmayan (kanıt yok) ---");
  console.log(
    "• Yerel OBS kurulumu / sahne düzeni bu bulut oturumunda doğrulanmadı."
  );
  console.log(
    "• Telegram RTMP canlı yayın ingest'i (gerçek izleyici akışı) doğrulanmadı."
  );
  console.log(
    "• End-to-end OBS → Telegram video yolu yalnızca Windows makinenizde test edilebilir."
  );

  if (results.windowsOnlyPending.length) {
    console.log("");
    console.log("--- Windows'ta yapılacaklar ---");
    for (const item of results.windowsOnlyPending) console.log(`• ${item}`);
  }

  console.log("");
  if (process.platform !== "win32") {
    console.log(
      "Tanı özeti (cloud): otomatik kontroller tamamlandı. OBS/Telegram canlı entegrasyonu BEKLEMEDE."
    );
    process.exit(validation.ok && nodeModules ? 0 : 1);
  }
  console.log(
    results.ok
      ? "Tanı özeti: kritik kontroller geçti."
      : "Tanı özeti: düzeltilmesi gereken sorunlar var."
  );
  process.exit(results.ok ? 0 : 1);
}

main().catch((err) => {
  console.error("Tanı çöktü:", err);
  process.exit(1);
});
