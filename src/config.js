import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./paths.js";
import { loadEnvFile } from "./load-env.js";
import {
  loadSecureCredentials,
  publicCredentialStatus,
  secureStoreExists,
} from "./secure-store.js";

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function mergeDeep(base, override) {
  const out = { ...base };
  for (const [key, value] of Object.entries(override || {})) {
    if (
      value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      base[key] &&
      typeof base[key] === "object" &&
      !Array.isArray(base[key])
    ) {
      out[key] = mergeDeep(base[key], value);
    } else if (value !== undefined) {
      out[key] = value;
    }
  }
  return out;
}

function envBool(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  return /^(1|true|yes|on)$/i.test(String(raw).trim());
}

function envInt(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

function parseIdList(raw) {
  return String(raw || "")
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => Number(s))
    .filter((n) => Number.isFinite(n));
}

export function loadConfig(options = {}) {
  const root = options.root || ROOT;
  loadEnvFile(root);

  const defaultPath = path.join(root, "config", "default.json");
  const localPath = path.join(root, "config", "local.json");
  let cfg = readJson(defaultPath);
  if (fs.existsSync(localPath)) cfg = mergeDeep(cfg, readJson(localPath));

  cfg.panel.host = process.env.PANEL_HOST || cfg.panel.host;
  cfg.panel.port = envInt("PANEL_PORT", cfg.panel.port);
  cfg.panel.secret = process.env.PANEL_SECRET || "";

  cfg.obs.host = process.env.OBS_HOST || cfg.obs.host;
  cfg.obs.port = envInt("OBS_PORT", cfg.obs.port);
  if (process.env.OBS_PASSWORD !== undefined) {
    cfg.obs.password = process.env.OBS_PASSWORD;
  }

  cfg.ffmpeg.binary = process.env.FFMPEG_BINARY || cfg.ffmpeg.binary;
  cfg.ffmpeg.videoBitrate =
    process.env.FFMPEG_VIDEO_BITRATE || cfg.ffmpeg.videoBitrate;
  cfg.ffmpeg.audioBitrate =
    process.env.FFMPEG_AUDIO_BITRATE || cfg.ffmpeg.audioBitrate;

  cfg.broadcast.engine =
    process.env.BROADCAST_ENGINE || cfg.broadcast.engine;
  cfg.broadcast.captureMode =
    process.env.CAPTURE_MODE || cfg.broadcast.captureMode;
  cfg.broadcast.monitorIndex = envInt(
    "MONITOR_INDEX",
    cfg.broadcast.monitorIndex
  );
  cfg.broadcast.windowTitle =
    process.env.WINDOW_TITLE || cfg.broadcast.windowTitle;
  cfg.broadcast.directInputUrl =
    process.env.DIRECT_INPUT_URL || cfg.broadcast.directInputUrl;
  cfg.broadcast.audioDevice =
    process.env.AUDIO_DEVICE || cfg.broadcast.audioDevice;

  cfg.telegram.botToken =
    process.env.TELEGRAM_BOT_TOKEN || cfg.telegram.botToken;
  cfg.telegram.peer = process.env.TELEGRAM_PEER || cfg.telegram.peer;
  cfg.telegram.allowedUserIds = parseIdList(
    process.env.TELEGRAM_ALLOWED_USER_IDS
  );
  cfg.telegram.apiId = process.env.TELEGRAM_API_ID
    ? Number(process.env.TELEGRAM_API_ID)
    : null;
  cfg.telegram.apiHash = process.env.TELEGRAM_API_HASH || "";
  cfg.telegram.session = process.env.TELEGRAM_SESSION || "";

  // Encrypted store overlays env (session etc.)
  if (cfg.panel.secret && secureStoreExists()) {
    try {
      const creds = loadSecureCredentials(cfg.panel.secret);
      if (creds) {
        if (creds.apiId) cfg.telegram.apiId = Number(creds.apiId);
        if (creds.apiHash) cfg.telegram.apiHash = creds.apiHash;
        if (creds.session) cfg.telegram.session = creds.session;
        if (creds.botToken) cfg.telegram.botToken = creds.botToken;
        if (creds.peer) cfg.telegram.peer = creds.peer;
        if (Array.isArray(creds.allowedUserIds) && creds.allowedUserIds.length) {
          cfg.telegram.allowedUserIds = creds.allowedUserIds;
        }
        cfg._credentialStatus = publicCredentialStatus(creds);
      }
    } catch (err) {
      cfg._credentialError = err.message;
    }
  } else {
    cfg._credentialStatus = publicCredentialStatus(
      cfg.telegram.session || cfg.telegram.apiId
        ? {
            apiId: cfg.telegram.apiId,
            apiHash: cfg.telegram.apiHash,
            session: cfg.telegram.session,
            botToken: cfg.telegram.botToken,
            peer: cfg.telegram.peer,
          }
        : null
    );
  }

  return cfg;
}

export function validateRuntimeConfig(cfg) {
  const errors = [];
  const warnings = [];

  if (!cfg.panel.secret || cfg.panel.secret.length < 16) {
    errors.push("PANEL_SECRET en az 16 karakter olmalı (.env).");
  }
  if (!cfg.telegram.botToken) {
    warnings.push("TELEGRAM_BOT_TOKEN yok — bot butonları çalışmaz.");
  }
  if (!(cfg.telegram.allowedUserIds || []).length) {
    warnings.push(
      "TELEGRAM_ALLOWED_USER_IDS boş — bot fail-closed (hiç kimse komut çalıştıramaz)."
    );
  }
  if (
    cfg.broadcast.engine === "ffmpeg" &&
    (cfg.broadcast.captureMode === "monitor" ||
      cfg.broadcast.captureMode === "window") &&
    !String(cfg.broadcast.audioDevice || "").trim()
  ) {
    warnings.push(
      "AUDIO_DEVICE boş — FFmpeg ekran/pencere yakalama sessiz anullsrc ile başlamaz."
    );
  }
  if (!cfg.telegram.apiId || !cfg.telegram.apiHash) {
    warnings.push(
      "TELEGRAM_API_ID / TELEGRAM_API_HASH yok — MTProto yayın oluşturma çalışmaz."
    );
  }
  if (!cfg.telegram.session) {
    warnings.push(
      "TELEGRAM_SESSION yok — panel veya npm run auth ile oturum açın."
    );
  }
  if (!cfg.telegram.peer) {
    warnings.push("TELEGRAM_PEER yok — yayın hedefi kanal/grup ayarlanmalı.");
  }
  if (!["obs", "ffmpeg"].includes(cfg.broadcast.engine)) {
    errors.push("BROADCAST_ENGINE obs veya ffmpeg olmalı.");
  }
  if (!["monitor", "window", "url"].includes(cfg.broadcast.captureMode)) {
    errors.push("CAPTURE_MODE monitor|window|url olmalı.");
  }
  return { ok: errors.length === 0, errors, warnings };
}

export { ROOT };
