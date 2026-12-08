#!/usr/bin/env node
import { loadConfig, validateRuntimeConfig } from "./config.js";
import { BroadcastManager } from "./broadcast/manager.js";
import { createTelegramBot } from "./bot/telegram-bot.js";
import { createPanelServer, listenPanel } from "./panel/server.js";
import { ensureDataDir } from "./secure-store.js";

async function main() {
  ensureDataDir();
  const cfg = loadConfig();
  const validation = validateRuntimeConfig(cfg);
  for (const w of validation.warnings) console.warn(`Uyarı: ${w}`);
  if (!validation.ok) {
    for (const e of validation.errors) console.error(`Hata: ${e}`);
    console.error("Düzeltmeler için KURULUM.md ve kontrol panelini kullanın.");
    process.exit(1);
  }

  console.log("Selena Telegram Canlı Yayın Yönetimi v2");
  console.log(
    `Motor varsayılanı: ${cfg.broadcast.engine} | yakalama: ${cfg.broadcast.captureMode}`
  );
  if (process.platform !== "win32") {
    console.warn(
      "Uyarı: Bu ortam Windows değil. OBS ekran yakalama ve gdigrab Windows'ta çalışır; FFmpeg burada test deseni kullanır."
    );
  }

  const manager = new BroadcastManager({ cfg });
  manager.on("status", (snap) => {
    console.log(`[yayın] ${snap.status}${snap.viewingLink ? ` link=${snap.viewingLink}` : ""}`);
  });

  const panelApp = createPanelServer({ cfg, manager });
  const server = await listenPanel(panelApp, cfg);

  const botCtl = createTelegramBot({ cfg, manager });
  if (botCtl.bot) {
    await botCtl.start();
  } else {
    console.warn("Bot token yok — yalnızca kontrol paneli aktif.");
  }

  const shutdown = async (sig) => {
    console.log(`Kapanıyor (${sig})…`);
    try {
      if (manager.state.status === "live" || manager.state.status === "starting") {
        await manager.stop();
      }
    } catch (err) {
      console.error(err);
    }
    try {
      await botCtl.stop?.();
    } catch {
      /* ignore */
    }
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
