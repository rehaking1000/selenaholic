#!/usr/bin/env node
import { loadConfig, validateConfig, maskSecret } from "./config.js";
import { buildObsStreamSettings, redactStreamKey } from "./rtmp.js";
import {
  createObsClient,
  connectObs,
  disconnectObs,
  getObsIdentity,
  getStreamStatus,
  applyTelegramStreamSettings,
  startStream,
  listScenes,
} from "./obs-client.js";
import { sendMessage, buildGoLiveMessage } from "./telegram.js";

function usage() {
  console.log(`Selena OBS ↔ Telegram yardımcı

Kullanım:
  node src/index.js              # bağlantı + durum
  node src/index.js --apply-rtmp # Telegram RTMP ayarını OBS'e yaz
  node src/index.js --start      # (isteğe bağlı) OBS yayını başlat
  node src/index.js --notify     # Telegram bildirim dene
  node src/diagnose.js           # tam tanı

Not: Cursor Cloud yerel OBS'inize bağlanamaz. Bu komutlar Windows PC'nizde çalıştırılmalıdır.
`);
}

async function main() {
  const args = new Set(process.argv.slice(2));
  if (args.has("-h") || args.has("--help")) {
    usage();
    process.exit(0);
  }

  const cfg = loadConfig();
  const wantApply = args.has("--apply-rtmp");
  const wantStart = args.has("--start") || cfg.behavior.autoStartObsStream;
  const wantNotify = args.has("--notify");

  const validation = validateConfig(cfg, {
    requireRtmp: wantApply,
    requireBot: wantNotify,
  });
  for (const w of validation.warnings) console.warn(`Uyarı: ${w}`);
  if (!validation.ok) {
    for (const e of validation.errors) console.error(`Hata: ${e}`);
    console.error("Yapılandırmayı düzeltin (.env). Ayrıntılar: KURULUM.md");
    process.exit(1);
  }

  console.log("Selena OBS ↔ Telegram yardımcısı başlıyor…");
  console.log(`OBS hedefi: ${cfg.obs.host}:${cfg.obs.port}`);
  if (cfg.telegram.rtmpServer) {
    console.log(`RTMP: ${cfg.telegram.rtmpServer} key=${redactStreamKey(cfg.telegram.streamKey)}`);
  }
  if (cfg.telegram.botToken) {
    console.log(`Bot token: ${maskSecret(cfg.telegram.botToken, 6)}`);
  }

  if (process.platform !== "win32") {
    console.warn(
      "Uyarı: Bu ortam Windows değil. Yerel OBS kurulumunuza erişilemez; bağlantı büyük olasılıkla başarısız olur."
    );
  }

  const obs = createObsClient();
  const conn = await connectObs(obs, cfg);
  if (!conn.ok) {
    console.error(`OBS bağlantısı kurulamadı: ${conn.error}`);
    console.error(
      "Windows kontrol listesi: OBS açık mı? Araçlar → WebSocket Sunucu Ayarları etkin mi? Port/şifre doğru mu?"
    );
    console.error(
      "Kanıt yok: Bu oturumda yerel OBS veya Telegram canlı yayını doğrulanmadı."
    );
    process.exit(2);
  }

  try {
    const id = await getObsIdentity(obs);
    console.log(
      `Bağlandı: OBS ${id.obsVersion} (${id.platformDescription || id.platform})`
    );
    const scenes = await listScenes(obs);
    console.log(
      `Aktif sahne: ${scenes.currentProgramSceneName} (${scenes.scenes.length} sahne)`
    );

    if (wantApply) {
      const built = buildObsStreamSettings(
        cfg.telegram.rtmpServer,
        cfg.telegram.streamKey
      );
      if (!built.ok) {
        console.error(built.error);
        process.exit(1);
      }
      await applyTelegramStreamSettings(
        obs,
        built.settings.server,
        built.settings.key
      );
      console.log("OBS Custom RTMP ayarları Telegram bilgileriyle güncellendi.");
      console.log(
        "Telegram Masaüstü'nde yayın penceresini açık tutun; OBS'te Start Streaming sonrası Telegram'da Start Streaming'e basın."
      );
    }

    if (wantStart) {
      const started = await startStream(obs);
      console.log(
        started.alreadyActive
          ? "OBS yayını zaten açıktı."
          : "OBS StartStream gönderildi."
      );
    }

    const status = await getStreamStatus(obs);
    console.log(
      status.active
        ? `Yayın aktif — süre ${status.timecode}`
        : "Yayın şu an kapalı."
    );

    if (wantNotify || (wantStart && cfg.telegram.notifyOnStart && cfg.telegram.botToken)) {
      if (!cfg.telegram.botToken || !cfg.telegram.chatId) {
        console.warn("Bildirim atlandı: bot token / chat id eksik.");
      } else {
        const msg = buildGoLiveMessage({ channelHint: "Telegram kanal/grup" });
        const sent = await sendMessage(
          cfg.telegram.botToken,
          cfg.telegram.chatId,
          msg
        );
        if (sent.ok) console.log(`Telegram bildirimi gönderildi (#${sent.messageId}).`);
        else console.error(`Telegram bildirimi başarısız: ${sent.error}`);
      }
    }

    console.log("");
    console.log(
      "Hatırlatma: Gerçek Telegram izleyici akışı yalnızca Windows + OBS + Telegram Masaüstü ile doğrulanır."
    );
  } finally {
    await disconnectObs(obs);
  }
}

main().catch((err) => {
  console.error("Çökme:", err);
  process.exit(1);
});
