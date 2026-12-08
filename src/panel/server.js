import express from "express";
import path from "node:path";
import { ROOT } from "../paths.js";
import {
  mergeCredentials,
  publicCredentialStatus,
  loadSecureCredentials,
} from "../secure-store.js";
import { beginPhoneLogin, completePhoneLogin } from "../mtproto/login-flow.js";
import {
  isAuthenticated,
  setSessionCookie,
  clearSessionCookie,
  assertLocalOrigin,
} from "../auth/panel-auth.js";
import { withObs, listCaptureSources } from "../obs/capture.js";
import { PUBLIC_FALLBACK_VIEWING_LINK } from "../mtproto/client.js";

/**
 * Local-only Windows control panel with auth + origin protection.
 */
export function createPanelServer({ cfg, manager }) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));

  app.use((req, res, next) => {
    const ip = req.socket.remoteAddress || "";
    if (!/^127\.0\.0\.1$|^::1$|^::ffff:127\.0\.0\.1$/.test(ip)) {
      return res.status(403).json({ error: "Yalnızca yerel erişim." });
    }
    next();
  });

  const publicDir = path.join(ROOT, "panel", "public");
  app.use(express.static(publicDir));

  let pendingLogin = null;

  function requireAuth(req, res, next) {
    if (!isAuthenticated(req, cfg.panel.secret)) {
      return res.status(401).json({ error: "Oturum gerekli. PANEL_SECRET ile giriş yapın." });
    }
    next();
  }

  function requireOrigin(req, res, next) {
    if (req.method === "GET" || req.method === "HEAD") return next();
    const check = assertLocalOrigin(req, cfg);
    if (!check.ok) return res.status(403).json({ error: check.error });
    next();
  }

  app.post("/api/login", requireOrigin, (req, res) => {
    const secret = String(req.body?.secret || "");
    if (!cfg.panel.secret || cfg.panel.secret.length < 16) {
      return res.status(500).json({ error: "Sunucuda PANEL_SECRET tanımlı değil." });
    }
    if (secret !== cfg.panel.secret) {
      return res.status(401).json({ error: "PANEL_SECRET hatalı." });
    }
    setSessionCookie(res, cfg.panel.secret);
    res.json({ ok: true });
  });

  app.post("/api/logout", requireOrigin, (_req, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  app.get("/api/status", (req, res) => {
    const authed = isAuthenticated(req, cfg.panel.secret);
    let creds = null;
    if (authed) {
      try {
        if (cfg.panel.secret) creds = loadSecureCredentials(cfg.panel.secret);
      } catch {
        /* ignore */
      }
    }
    res.json({
      authenticated: authed,
      broadcast: authed
        ? manager.getSnapshot()
        : { status: manager.state.status, engine: manager.state.engine },
      credentials: authed ? publicCredentialStatus(creds) : { hasStore: false },
      config: authed
        ? {
            engine: cfg.broadcast.engine,
            captureMode: cfg.broadcast.captureMode,
            monitorIndex: cfg.broadcast.monitorIndex,
            windowTitle: cfg.broadcast.windowTitle,
            directInputUrl: cfg.broadcast.directInputUrl,
            audioDevice: cfg.broadcast.audioDevice,
            peer: cfg.telegram.peer,
            title: cfg.broadcast.title,
            canvas: "1920x1080",
            fallbackViewingLink: PUBLIC_FALLBACK_VIEWING_LINK,
            panel: { host: cfg.panel.host, port: cfg.panel.port },
            allowedUserIdsConfigured: (cfg.telegram.allowedUserIds || []).length > 0,
          }
        : { panel: { host: cfg.panel.host, port: cfg.panel.port } },
      claims: {
        localObsVerified: false,
        telegramLiveStreamVerified: false,
        mediaVerified: Boolean(manager.state.mediaVerified),
        note:
          manager.state.status === "live" && manager.state.mediaVerified
            ? "Encoder/OBS çıktısı doğrulandı; izleyici tarafı Windows'ta teyit edilmelidir."
            : "LIVE değil veya medya doğrulanmadı.",
      },
    });
  });

  app.get("/api/sources", requireAuth, async (_req, res) => {
    try {
      const listed = await withObs(cfg, async (obs) => ({
        sources: await listCaptureSources(obs),
      }));
      if (listed.ok === false) {
        return res.json({
          ok: false,
          error: listed.error,
          sources: [
            { id: "monitor:0", kind: "monitor", monitorIndex: 0, label: "Monitör 0" },
            { id: "window:custom", kind: "window", label: "Pencere (başlık)" },
          ],
        });
      }
      res.json({ ok: true, sources: listed.sources });
    } catch (err) {
      res.status(500).json({ error: err.message || String(err) });
    }
  });

  app.post("/api/preview", requireAuth, requireOrigin, (req, res) => {
    try {
      const engine = req.body?.engine || cfg.broadcast.engine;
      if (req.body?.captureMode) cfg.broadcast.captureMode = req.body.captureMode;
      if (req.body?.monitorIndex != null) {
        cfg.broadcast.monitorIndex = Number(req.body.monitorIndex);
      }
      if (req.body?.windowTitle != null) {
        cfg.broadcast.windowTitle = String(req.body.windowTitle);
      }
      if (req.body?.audioDevice != null) {
        cfg.broadcast.audioDevice = String(req.body.audioDevice);
      }
      const preview = manager.createCapturePreview({ engine });
      res.json({ ok: true, preview });
    } catch (err) {
      res.status(500).json({ error: err.message || String(err) });
    }
  });

  app.post("/api/preview/approve", requireAuth, requireOrigin, (req, res) => {
    try {
      const token = String(req.body?.token || "");
      const result = manager.approveCapture(token);
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(400).json({ error: err.message || String(err) });
    }
  });

  app.post("/api/broadcast/start", requireAuth, requireOrigin, async (req, res) => {
    try {
      const snap = await manager.start({
        engine: req.body?.engine,
        title: req.body?.title,
        revoke: Boolean(req.body?.revoke),
        approvalToken: req.body?.approvalToken,
      });
      res.json({ ok: true, broadcast: snap });
    } catch (err) {
      res.status(500).json({ error: err.message || String(err) });
    }
  });

  app.post("/api/broadcast/stop", requireAuth, requireOrigin, async (_req, res) => {
    try {
      const snap = await manager.stop();
      res.json({ ok: true, broadcast: snap });
    } catch (err) {
      res.status(500).json({ error: err.message || String(err) });
    }
  });

  app.post("/api/settings/capture", requireAuth, requireOrigin, (req, res) => {
    const b = req.body || {};
    if (b.engine) cfg.broadcast.engine = b.engine;
    if (b.captureMode) cfg.broadcast.captureMode = b.captureMode;
    if (b.monitorIndex != null) cfg.broadcast.monitorIndex = Number(b.monitorIndex);
    if (b.windowTitle != null) cfg.broadcast.windowTitle = String(b.windowTitle);
    if (b.directInputUrl != null) {
      cfg.broadcast.directInputUrl = String(b.directInputUrl);
    }
    if (b.audioDevice != null) cfg.broadcast.audioDevice = String(b.audioDevice);
    if (b.title) cfg.broadcast.title = String(b.title);
    res.json({ ok: true, config: cfg.broadcast });
  });

  app.post("/api/credentials", requireAuth, requireOrigin, (req, res) => {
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
      if (Object.prototype.hasOwnProperty.call(b, "allowedUserIds")) {
        patch.allowedUserIds = allowedUserIds;
      }

      const saved = mergeCredentials(cfg.panel.secret, patch);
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

  app.post("/api/mtproto/send-code", requireAuth, requireOrigin, async (req, res) => {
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

  app.post("/api/mtproto/confirm", requireAuth, requireOrigin, async (req, res) => {
    try {
      if (!pendingLogin?.client) {
        return res.status(400).json({ error: "Önce kod gönderin." });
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
        note: "Oturum kaydedildi.",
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
      console.log(`Kontrol paneli: http://${host}:${port}/ (PANEL_SECRET ile giriş)`);
      resolve(server);
    });
  });
}
