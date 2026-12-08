/**
 * Telegram RTMP helpers — format validation only.
 * Does not open a live stream or talk to Telegram CDN from the cloud.
 */

const TELEGRAM_RTMP_RE =
  /^rtmps?:\/\/[a-z0-9.-]+\.rtmp\.t\.me\/s\/?$/i;

/**
 * Accept common Telegram RTMP server forms.
 * Examples:
 *   rtmps://dc4-1.rtmp.t.me/s/
 *   rtmp://dc4-1.rtmp.t.me/s/
 */
export function validateRtmpServer(server) {
  const value = String(server || "").trim();
  if (!value) {
    return { ok: false, error: "TELEGRAM_RTMP_SERVER boş." };
  }
  if (!/^rtmps?:\/\//i.test(value)) {
    return {
      ok: false,
      error: "TELEGRAM_RTMP_SERVER rtmp:// veya rtmps:// ile başlamalı.",
    };
  }
  if (!/rtmp\.t\.me/i.test(value)) {
    return {
      ok: false,
      error:
        "TELEGRAM_RTMP_SERVER Telegram RTMP host'u gibi görünmüyor (rtmp.t.me beklenir).",
    };
  }
  // Soft check: allow trailing path variations, warn via ok + normalized
  const normalized = value.replace(/\/?$/, "/");
  if (!TELEGRAM_RTMP_RE.test(normalized) && !/rtmp\.t\.me\/s/i.test(value)) {
    return {
      ok: false,
      error:
        "TELEGRAM_RTMP_SERVER yolu beklenmedik. Telegram'dan kopyalanan Server URL'yi kullanın.",
    };
  }
  return { ok: true, normalized };
}

/**
 * Stream keys from Telegram are opaque; we only reject empty / placeholder values.
 */
export function validateStreamKey(key) {
  const value = String(key || "").trim();
  if (!value) {
    return { ok: false, error: "TELEGRAM_STREAM_KEY boş." };
  }
  if (/^(your|changeme|xxx|todo|test)_?(key)?$/i.test(value)) {
    return {
      ok: false,
      error: "TELEGRAM_STREAM_KEY yer tutucu görünüyor; gerçek anahtarı yapıştırın.",
    };
  }
  if (value.length < 8) {
    return {
      ok: false,
      error: "TELEGRAM_STREAM_KEY çok kısa; Telegram'dan kopyalandığından emin olun.",
    };
  }
  return { ok: true, length: value.length };
}

/**
 * Build OBS Custom service settings object (never logs the raw key).
 */
export function buildObsStreamSettings(server, key) {
  const serverCheck = validateRtmpServer(server);
  const keyCheck = validateStreamKey(key);
  if (!serverCheck.ok || !keyCheck.ok) {
    return {
      ok: false,
      error: serverCheck.error || keyCheck.error,
    };
  }
  return {
    ok: true,
    settings: {
      server: serverCheck.normalized || String(server).trim(),
      key: String(key).trim(),
    },
  };
}

/**
 * Redact key for logs / diagnose output.
 */
export function redactStreamKey(key) {
  const value = String(key || "");
  if (!value) return "(boş)";
  if (value.length <= 6) return "*".repeat(value.length);
  return `${value.slice(0, 2)}${"*".repeat(value.length - 6)}${value.slice(-4)}`;
}
