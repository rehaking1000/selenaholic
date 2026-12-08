import express from "express";
import path from "node:path";
import { ROOT } from "../paths.js";
import {
  mergeCredentials,
  publicCredentialStatus,
  loadSecureCredentials,
} from "../secure-store.js";
import { beginPhoneLogin, completePhoneLogin } from "../mtproto/login-flow.js";

/**
 * Local-only Windows control panel (127.0.0.1).
 */
export function createPanelServer({ cfg, manager }) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));

  // Bind intention: loopback only — middleware rejects non-local Host abuse attempts lightly
  app.use((req, res, next) => {
    const ip = req.socket.remoteAddress || "";
    if (!/^127\.0\.0\.1$|^::1$|^::ffff:127\.0\.0\.1$/.test(ip)) {
      return res.status(403).json({ error: "Yalnızca yerel erişim." });
    }
    next();
  });

  const publicDir = path.join(ROOT, "panel", "public");
  app.use(express.static(publicDir));

  let pendingLogin = null; // beginPhoneLogin result

  app.get("/api/status", (_req, res) => {
    let creds = null;
    try {
      if (cfg.panel.secret) creds = loadSecureCredentials(cfg.panel.secret);
    } catch {
      /* ignore */
    }
    res.json({
      broadcast: manager.getSnapshot(),
      credentials: publicCredentialStatus(creds),
      config: {
        engine: cfg.broadcast.engine,
        captureMode: cfg.broadcast.captureMode,
        monitorIndex: cfg.broadcast.monitorIndex,
        windowTitle: cfg.broadcast.windowTitle,
        directInputUrl: cfg.broadcast.directInputUrl,
        peer: cfg.telegram.peer,
        title: cfg.broadcast.title,
        panel: { host: cfg.panel.host, port: cfg.panel.port },
      },
      claims: {
        localObsVerified: false,
        telegramLiveStreamVerified: manager.state.status === "live",
        note:
          manager.state.status === "live"
            ? "Bu süreç yayını başlattı; izlenebilirlik Windows + Telegram istemcisinde doğrulanmalıdır."
            : "Canlı yayın şu an aktif değil.",
      },
    });
  });

  app.post("/api/broadcast/start", async (req, res) => {
    try {
      const snap = await manager.start({
        engine: req.body?.engine,
        title: req.body?.title,
        revoke: Boolean(req.body?.revoke),
      });
      res.json({ ok: true, broadcast: snap });
    } catch (err) {
      res.status(500).json({ error: err.message || String(err) });
    }
  });

  app.post("/api/broadcast/stop", async (_req, res) => {
    try {
      const snap = await manager.stop();
      res.json({ ok: true, broadcast: snap });
    } catch (err) {
      res.status(500).json({ error: err.message || String(err) });
    }
  });

  app.post("/api/settings/capture", (req, res) => {
    const b = req.body || {};
    if (b.engine) cfg.broadcast.engine = b.engine;
    if (b.captureMode) cfg.broadcast.captureMode = b.captureMode;
    if (b.monitorIndex != null) cfg.broadcast.monitorIndex = Number(b.monitorIndex);
    if (b.windowTitle != null) cfg.broadcast.windowTitle = String(b.windowTitle);
    if (b.directInputUrl != null) {
      cfg.broadcast.directInputUrl = String(b.directInputUrl);
    }
    if (b.title) cfg.broadcast.title = String(b.title);
    res.json({ ok: true, config: cfg.broadcast });
  });

  app.post("/api/credentials", (req, res) => {
    try {
      if (!cfg.panel.secret || cfg.panel.secret.length < 16) {
        return res.status(400).json({ error: "PANEL_SECRET eksik/kısa." });
      }
      const b = req.body || {};
      const allowedUserIds = String(b.allowedUserIds || "")
        .split(/[,\s]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map(Number)
        .filter((n) => Number.isFinite(n));

      const patch = {};
      if (b.apiId) patch.apiId = Number(b.apiId);
      if (b.apiHash) patch.apiHash = String(b.apiHash);
      if (b.botToken) patch.botToken = String(b.botToken);
      if (b.peer) patch.peer = String(b.peer);
      if (b.session) patch.session = String(b.session);
      if (allowedUserIds.length) patch.allowedUserIds = allowedUserIds;

      const saved = mergeCredentials(cfg.panel.secret, patch);
      // Hot-apply non-session fields
      if (patch.apiId) cfg.telegram.apiId = patch.apiId;
      if (patch.apiHash) cfg.telegram.apiHash = patch.apiHash;
      if (patch.botToken) cfg.telegram.botToken = patch.botToken;
      if (patch.peer) cfg.telegram.peer = patch.peer;
      if (patch.session) cfg.telegram.session = patch.session;
      if (patch.allowedUserIds) cfg.telegram.allowedUserIds = patch.allowedUserIds;

      res.json({ ok: true, credentials: publicCredentialStatus(saved) });
    } catch (err) {
      res.status(500).json({ error: err.message || String(err) });
    }
  });

  app.post("/api/mtproto/send-code", async (req, res) => {
    try {
      const phone = String(req.body?.phone || "").trim();
      const apiId = Number(req.body?.apiId || cfg.telegram.apiId);
      const apiHash = String(req.body?.apiHash || cfg.telegram.apiHash || "");
      if (!phone || !apiId || !apiHash) {
        return res.status(400).json({ error: "phone, apiId, apiHash gerekli." });
      }
      if (pendingLogin?.client) {
        try {
          await pendingLogin.client.disconnect();
        } catch {
          /* ignore */
        }
      }
      pendingLogin = await beginPhoneLogin({ apiId, apiHash, phone });
      res.json({
        ok: true,
        phoneCodeHash: pendingLogin.phoneCodeHash,
        isCodeViaApp: pendingLogin.isCodeViaApp,
      });
    } catch (err) {
      res.status(500).json({ error: err.message || String(err) });
    }
  });

  app.post("/api/mtproto/confirm", async (req, res) => {
    try {
      if (!pendingLogin?.client) {
        return res.status(400).json({ error: "Önce kod gönderin." });
      }
      if (!cfg.panel.secret || cfg.panel.secret.length < 16) {
        return res.status(400).json({ error: "PANEL_SECRET eksik." });
      }
      const phoneCode = String(req.body?.phoneCode || "").trim();
      const password = String(req.body?.password || "");
      const completed = await completePhoneLogin(pendingLogin, {
        phoneCode,
        password,
      });

      const peer = String(req.body?.peer || cfg.telegram.peer || "");
      const botToken = String(req.body?.botToken || cfg.telegram.botToken || "");
      const saved = mergeCredentials(cfg.panel.secret, {
        apiId: completed.apiId,
        apiHash: completed.apiHash,
        session: completed.session,
        phone: completed.phone,
        peer,
        botToken,
        allowedUserIds: cfg.telegram.allowedUserIds,
      });
      cfg.telegram.apiId = completed.apiId;
      cfg.telegram.apiHash = completed.apiHash;
      cfg.telegram.session = completed.session;
      if (peer) cfg.telegram.peer = peer;
      if (botToken) cfg.telegram.botToken = botToken;

      try {
        await pendingLogin.client.disconnect();
      } catch {
        /* ignore */
      }
      pendingLogin = null;
      res.json({
        ok: true,
        credentials: publicCredentialStatus(saved),
        note: "Oturum kaydedildi. Bot token değiştiyse start.bat ile yeniden başlatın.",
      });
    } catch (err) {
      const status = err.needPassword ? 401 : 500;
      res.status(status).json({
        error: err.message || String(err),
        needPassword: Boolean(err.needPassword),
      });
    }
  });

  return app;
}

export function listenPanel(app, cfg) {
  const host = cfg.panel.host || "127.0.0.1";
  const port = cfg.panel.port || 8787;
  return new Promise((resolve) => {
    const server = app.listen(port, host, () => {
      console.log(`Kontrol paneli: http://${host}:${port}/`);
      resolve(server);
    });
  });
}
