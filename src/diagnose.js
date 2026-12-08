#!/usr/bin/env node
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { loadConfig, validateRuntimeConfig, ROOT } from "./config.js";
import { secureStoreExists } from "./secure-store.js";
import { connectObs, createObsClient, disconnectObs } from "./obs/websocket.js";

function line(ok, label, detail = "") {
  const mark = ok === true ? "OK" : ok === "skip" ? "--" : "!!";
  console.log(`[${mark}] ${label}${detail ? ` — ${detail}` : ""}`);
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
    socket.on("error", (err) => finish({ ok: false, error: err.message }));
  });
}

async function main() {
  console.log("=== Selena Live Tanı v2 ===");
  console.log(`Kök: ${ROOT}`);
  console.log(`Node: ${process.version} | ${process.platform}`);
  console.log("");

  const required = [
    "setup.bat",
    "start.bat",
    "stop.bat",
    "diagnose.bat",
    "panel.bat",
    "package.json",
    "KURULUM.md",
    "src/app.js",
    "src/broadcast/manager.js",
    "src/mtproto/client.js",
    "src/ffmpeg/streamer.js",
    "src/obs/capture.js",
    "src/bot/telegram-bot.js",
    "panel/public/index.html",
  ];
  let filesOk = true;
  for (const rel of required) {
    const ok = fs.existsSync(path.join(ROOT, rel));
    line(ok, rel);
    if (!ok) filesOk = false;
  }

  const deps = [
    "obs-websocket-js",
    "telegraf",
    "teleproto",
    "express",
  ];
  for (const d of deps) {
    const ok = fs.existsSync(path.join(ROOT, "node_modules", d));
    line(ok, `npm:${d}`);
    if (!ok) filesOk = false;
  }

  const cfg = loadConfig();
  const v = validateRuntimeConfig(cfg);
  for (const w of v.warnings) line("skip", "Uyarı", w);
  for (const e of v.errors) line(false, "Hata", e);

  line(secureStoreExists(), "data/credentials.enc");
  line(Boolean(cfg.telegram.session), "MTProto session");
  line(Boolean(cfg.telegram.botToken), "Bot token");
  line(Boolean(cfg.telegram.peer), "Peer");

  const ff = spawnSync(cfg.ffmpeg.binary || "ffmpeg", ["-version"], {
    encoding: "utf8",
  });
  line(ff.status === 0, "FFmpeg", ff.status === 0 ? ff.stdout.split("\n")[0] : ff.error?.message || "yok");

  const tcp = await checkTcp(cfg.obs.host, cfg.obs.port);
  if (tcp.ok) {
    line(true, `OBS TCP ${cfg.obs.host}:${cfg.obs.port}`);
    const obs = createObsClient();
    const conn = await connectObs(obs, cfg);
    line(conn.ok, "OBS WebSocket", conn.ok ? conn.url : conn.error);
    await disconnectObs(obs);
  } else {
    line(false, `OBS TCP ${cfg.obs.host}:${cfg.obs.port}`, tcp.error);
    if (process.platform !== "win32") {
      line("skip", "Bulut notu", "Yerel OBS yok — beklenen.");
    }
  }

  console.log("");
  console.log("--- Kanıt sınırları ---");
  console.log("• Bu tanı MTProto ile gerçek livestream oluşturmaz.");
  console.log("• Gerçek Telegram izleyici akışı Windows entegrasyon testidir.");
  console.log("• Ayrıntı: WINDOWS-TESTLERI.md + TEST-MATRISI.md");

  // Cloud/Linux: OBS yokluğu başarısızlık sayılmaz. Windows'ta OBS TCP beklenir.
  let exitCode = 0;
  if (!filesOk || !v.ok || ff.status !== 0) exitCode = 1;
  if (process.platform === "win32" && !tcp.ok) exitCode = 1;
  process.exit(exitCode);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
