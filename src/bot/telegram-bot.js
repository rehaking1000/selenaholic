import { Telegraf, Markup } from "telegraf";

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

function isAllowed(cfg, ctx) {
  const allowed = cfg.telegram.allowedUserIds || [];
  if (!allowed.length) return true; // open if not configured (local use)
  const id = ctx.from?.id;
  return allowed.includes(Number(id));
}

/**
 * Telegram bot that actually starts/stops the BroadcastManager.
 */
export function createTelegramBot({ cfg, manager }) {
  if (!cfg.telegram.botToken) {
    return { bot: null, start: async () => {}, stop: async () => {} };
  }

  const bot = new Telegraf(cfg.telegram.botToken);

  const deny = async (ctx) => {
    await ctx.reply("Bu botu kullanma yetkiniz yok.");
  };

  bot.start(async (ctx) => {
    if (!isAllowed(cfg, ctx)) return deny(ctx);
    await ctx.reply(
      "Selena Canlı Yayın Yönetimi\n\nButonlarla yayını başlatıp durdurabilirsiniz. MTProto oturumu ve peer ayarlı olmalıdır.",
      controlKeyboard(manager.state.status === "live")
    );
  });

  bot.command("panel", async (ctx) => {
    if (!isAllowed(cfg, ctx)) return deny(ctx);
    await ctx.reply(
      `Yerel kontrol paneli: http://${cfg.panel.host}:${cfg.panel.port}/\n(Yalnızca bu Windows bilgisayarda açılır.)`,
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
    await ctx.answerCbQuery("Yayın başlatılıyor…").catch(() => {});
    try {
      const snap = await manager.start({ engine });
      const lines = [
        "✅ Yayın başlatıldı",
        `Motor: ${snap.engine}`,
        snap.viewingLink ? `İzle: ${snap.viewingLink}` : "İzleme linki alınamadı (kanal linkini paylaşın).",
      ];
      await ctx.editMessageText(lines.join("\n"), {
        ...controlKeyboard(true),
        disable_web_page_preview: false,
      }).catch(async () => {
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
      await ctx.editMessageText("⏹ Yayın durduruldu.", controlKeyboard(false)).catch(
        async () => ctx.reply("⏹ Yayın durduruldu.", controlKeyboard(false))
      );
    } catch (err) {
      await ctx.reply(`Durdurma hatası: ${err.message}`, controlKeyboard(false));
    }
  });

  bot.action("live_link", async (ctx) => {
    if (!isAllowed(cfg, ctx)) return deny(ctx);
    await ctx.answerCbQuery().catch(() => {});
    const snap = manager.getSnapshot();
    await ctx.reply(
      snap.viewingLink
        ? `İzleme linki:\n${snap.viewingLink}`
        : "Aktif izleme linki yok. Önce yayını başlatın.",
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
      console.log("Telegram bot polling aktif.");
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
    snap.viewingLink ? `Link: ${snap.viewingLink}` : "Link: —",
    snap.startedAt ? `Başlangıç: ${snap.startedAt}` : null,
    snap.error ? `Hata: ${snap.error}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}
