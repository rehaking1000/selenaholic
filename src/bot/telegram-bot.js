import { Telegraf, Markup } from "telegraf";
import { requiresCaptureApproval } from "../broadcast/approval.js";
import { PUBLIC_FALLBACK_VIEWING_LINK } from "../mtproto/client.js";

function controlKeyboard(isLive) {
  if (isLive) {
    return Markup.inlineKeyboard([
      [Markup.button.callback("⏹ Yayını Durdur", "live_stop")],
      [Markup.button.callback("🔗 İzleme Linki", "live_link")],
      [Markup.button.callback("📊 Durum", "live_status")],
    ]);
  }
  return Markup.inlineKeyboard([
    [
      Markup.button.callback("🔴 OBS ile Başlat", "live_start_obs"),
      Markup.button.callback("🎞 FFmpeg ile Başlat", "live_start_ffmpeg"),
    ],
    [Markup.button.callback("📊 Durum", "live_status")],
  ]);
}

/**
 * Fail-closed: empty allowlist denies everyone.
 */
export function isAllowed(cfg, ctx) {
  const allowed = cfg.telegram.allowedUserIds || [];
  if (!allowed.length) return false;
  const id = ctx.from?.id;
  if (id == null) return false;
  return allowed.includes(Number(id));
}

export function createTelegramBot({ cfg, manager }) {
  if (!cfg.telegram.botToken) {
    return { bot: null, start: async () => {}, stop: async () => {} };
  }

  const bot = new Telegraf(cfg.telegram.botToken);

  const deny = async (ctx) => {
    const allowed = cfg.telegram.allowedUserIds || [];
    const msg = !allowed.length
      ? "Bot kapalı (fail-closed): TELEGRAM_ALLOWED_USER_IDS boş. Yönetici id ekleyin."
      : "Bu botu kullanma yetkiniz yok.";
    await ctx.reply(msg);
  };

  bot.start(async (ctx) => {
    if (!isAllowed(cfg, ctx)) return deny(ctx);
    await ctx.reply(
      "Selena Canlı Yayın Yönetimi\n\nEkran yakalama için önce yerel panelde önizleme + onay gerekir.",
      controlKeyboard(manager.state.status === "live")
    );
  });

  bot.command("panel", async (ctx) => {
    if (!isAllowed(cfg, ctx)) return deny(ctx);
    await ctx.reply(
      `Yerel kontrol paneli: http://${cfg.panel.host}:${cfg.panel.port}/\nGiriş: PANEL_SECRET`,
      controlKeyboard(manager.state.status === "live")
    );
  });

  bot.command("status", async (ctx) => {
    if (!isAllowed(cfg, ctx)) return deny(ctx);
    await ctx.reply(formatStatus(manager.getSnapshot()), {
      ...controlKeyboard(manager.state.status === "live"),
      disable_web_page_preview: true,
    });
  });

  async function handleStart(ctx, engine) {
    if (!isAllowed(cfg, ctx)) return deny(ctx);
    await ctx.answerCbQuery("Kontrol ediliyor…").catch(() => {});
    try {
      const captureMode = cfg.broadcast.captureMode || "monitor";
      let approvalToken;
      if (requiresCaptureApproval(captureMode)) {
        const st = manager.approvalGate.getStatus();
        if (!st.approved || !st.token) {
          await ctx.reply(
            "Ekran/pencere yakalama için önce panelde önizleme oluşturup onaylayın; sonra bot ile başlatın.",
            controlKeyboard(false)
          );
          return;
        }
        approvalToken = st.token;
      }
      const snap = await manager.start({ engine, approvalToken });
      const lines = [
        "✅ Yayın LIVE (medya/encoder doğrulandı)",
        `Motor: ${snap.engine}`,
        `İzle: ${snap.viewingLink || PUBLIC_FALLBACK_VIEWING_LINK}`,
      ];
      await ctx
        .editMessageText(lines.join("\n"), {
          ...controlKeyboard(true),
          disable_web_page_preview: false,
        })
        .catch(async () => {
          await ctx.reply(lines.join("\n"), controlKeyboard(true));
        });
    } catch (err) {
      await ctx.reply(`Başlatma hatası: ${err.message}`, controlKeyboard(false));
    }
  }

  bot.action("live_start_obs", (ctx) => handleStart(ctx, "obs"));
  bot.action("live_start_ffmpeg", (ctx) => handleStart(ctx, "ffmpeg"));

  bot.action("live_stop", async (ctx) => {
    if (!isAllowed(cfg, ctx)) return deny(ctx);
    await ctx.answerCbQuery("Durduruluyor…").catch(() => {});
    try {
      await manager.stop();
      await ctx
        .editMessageText("⏹ Yayın durduruldu.", controlKeyboard(false))
        .catch(async () => ctx.reply("⏹ Yayın durduruldu.", controlKeyboard(false)));
    } catch (err) {
      await ctx.reply(`Durdurma hatası: ${err.message}`, controlKeyboard(false));
    }
  });

  bot.action("live_link", async (ctx) => {
    if (!isAllowed(cfg, ctx)) return deny(ctx);
    await ctx.answerCbQuery().catch(() => {});
    const snap = manager.getSnapshot();
    await ctx.reply(
      `İzleme linki:\n${snap.viewingLink || PUBLIC_FALLBACK_VIEWING_LINK}`,
      controlKeyboard(snap.status === "live")
    );
  });

  bot.action("live_status", async (ctx) => {
    if (!isAllowed(cfg, ctx)) return deny(ctx);
    await ctx.answerCbQuery().catch(() => {});
    const snap = manager.getSnapshot();
    await ctx.reply(formatStatus(snap), controlKeyboard(snap.status === "live"));
  });

  return {
    bot,
    start: async () => {
      await bot.launch({ dropPendingUpdates: true });
      console.log("Telegram bot polling aktif (fail-closed allowlist).");
    },
    stop: async () => {
      bot.stop("shutdown");
    },
  };
}

function formatStatus(snap) {
  return [
    `Durum: ${snap.status}`,
    `Motor: ${snap.engine}`,
    `Medya doğrulandı: ${snap.mediaVerified ? "evet" : "hayır"}`,
    `Link: ${snap.viewingLink || PUBLIC_FALLBACK_VIEWING_LINK}`,
    snap.startedAt ? `Başlangıç: ${snap.startedAt}` : null,
    snap.error ? `Hata: ${snap.error}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}
