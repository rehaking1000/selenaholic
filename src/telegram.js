/**
 * Telegram Bot API helpers (notifications only).
 * Live RTMP ingest cannot be verified from Cursor Cloud.
 */

const API = "https://api.telegram.org";

export function botApiUrl(token, method) {
  return `${API}/bot${token}/${method}`;
}

export async function getMe(token, { fetchImpl = fetch } = {}) {
  const res = await fetchImpl(botApiUrl(token, "getMe"));
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    return {
      ok: false,
      error: data.description || `HTTP ${res.status}`,
      status: res.status,
    };
  }
  return { ok: true, bot: data.result };
}

export async function sendMessage(
  token,
  chatId,
  text,
  { fetchImpl = fetch, disablePreview = true } = {}
) {
  const res = await fetchImpl(botApiUrl(token, "sendMessage"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      disable_web_page_preview: disablePreview,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    return {
      ok: false,
      error: data.description || `HTTP ${res.status}`,
      status: res.status,
    };
  }
  return { ok: true, messageId: data.result?.message_id };
}

export function buildGoLiveMessage({ channelHint = "Telegram", when = new Date() } = {}) {
  const ts = when.toISOString().replace("T", " ").replace(/\.\d+Z$/, " UTC");
  return `🔴 Selena yayını başladı (${channelHint})\nZaman: ${ts}\nKaynak: OBS → Telegram RTMP`;
}

/**
 * Format-only check used by diagnose without network.
 */
export function looksLikeBotToken(token) {
  return /^\d+:[A-Za-z0-9_-]{20,}$/.test(String(token || "").trim());
}
