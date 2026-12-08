import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvFile } from "./load-env.js";
import { validateRtmpServer, validateStreamKey } from "./rtmp.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, "..");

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

/**
 * Load default + optional local.json + .env overrides.
 */
export function loadConfig(options = {}) {
  const root = options.root || ROOT;
  loadEnvFile(root);

  const defaultPath = path.join(root, "config", "default.json");
  const localPath = path.join(root, "config", "local.json");
  let cfg = readJson(defaultPath);
  if (fs.existsSync(localPath)) {
    cfg = mergeDeep(cfg, readJson(localPath));
  }

  cfg.obs.host = process.env.OBS_HOST || cfg.obs.host;
  cfg.obs.port = envInt("OBS_PORT", cfg.obs.port);
  if (process.env.OBS_PASSWORD !== undefined) {
    cfg.obs.password = process.env.OBS_PASSWORD;
  }

  cfg.telegram.rtmpServer =
    process.env.TELEGRAM_RTMP_SERVER || cfg.telegram.rtmpServer;
  cfg.telegram.streamKey =
    process.env.TELEGRAM_STREAM_KEY || cfg.telegram.streamKey;
  cfg.telegram.botToken =
    process.env.TELEGRAM_BOT_TOKEN || cfg.telegram.botToken;
  cfg.telegram.chatId = process.env.TELEGRAM_CHAT_ID || cfg.telegram.chatId;

  cfg.behavior.autoStartObsStream = envBool(
    "AUTO_START_OBS_STREAM",
    cfg.behavior.autoStartObsStream
  );

  return cfg;
}

/**
 * Validate config for runtime use. Returns { ok, errors[], warnings[] }.
 */
export function validateConfig(cfg, { requireRtmp = false, requireBot = false } = {}) {
  const errors = [];
  const warnings = [];

  if (!cfg?.obs?.host) errors.push("OBS host boş olamaz.");
  const port = Number(cfg?.obs?.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    errors.push(`OBS port geçersiz: ${cfg?.obs?.port}`);
  }
  if (!cfg.obs.password) {
    warnings.push(
      "OBS şifresi boş. Yerel kullanımda sorun olmayabilir; OBS'te şifre varsa .env içine yazın."
    );
  }

  const server = String(cfg.telegram.rtmpServer || "").trim();
  const key = String(cfg.telegram.streamKey || "").trim();

  if (requireRtmp || server || key) {
    const serverCheck = validateRtmpServer(server);
    if (!serverCheck.ok) errors.push(serverCheck.error);
    const keyCheck = validateStreamKey(key);
    if (!keyCheck.ok) errors.push(keyCheck.error);
  } else {
    warnings.push(
      "Telegram RTMP bilgisi henüz yok. OBS'te elle yapılandıracaksanız sorun değil; otomatik kontrol için .env doldurun."
    );
  }

  const token = String(cfg.telegram.botToken || "").trim();
  const chatId = String(cfg.telegram.chatId || "").trim();
  if (requireBot || token || chatId) {
    if (!/^\d+:[A-Za-z0-9_-]+$/.test(token)) {
      errors.push(
        "TELEGRAM_BOT_TOKEN formatı geçersiz (beklenen: 123456:ABC-...)."
      );
    }
    if (!chatId) errors.push("TELEGRAM_CHAT_ID boş olamaz.");
  } else {
    warnings.push(
      "Telegram bot bildirimi kapalı (token/chat id yok). Yalnızca OBS/RTMP yardımcı olarak çalışır."
    );
  }

  return { ok: errors.length === 0, errors, warnings };
}

export function maskSecret(value, keep = 4) {
  const s = String(value || "");
  if (!s) return "(boş)";
  if (s.length <= keep) return "*".repeat(s.length);
  return `${"*".repeat(Math.max(4, s.length - keep))}${s.slice(-keep)}`;
}
