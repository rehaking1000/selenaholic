import crypto from "node:crypto";

const COOKIE = "selena_panel_session";

export function derivePanelToken(secret) {
  return crypto.createHmac("sha256", String(secret)).update("panel-session-v1").digest("hex");
}

export function parseCookies(header = "") {
  const out = {};
  for (const part of String(header).split(";")) {
    const i = part.indexOf("=");
    if (i <= 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export function isAuthenticated(req, secret) {
  if (!secret || String(secret).length < 16) return false;
  const cookies = parseCookies(req.headers.cookie || "");
  const expected = derivePanelToken(secret);
  const got = cookies[COOKIE] || "";
  if (!got || got.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}

export function setSessionCookie(res, secret, { secure = false } = {}) {
  const token = derivePanelToken(secret);
  const parts = [
    `${COOKIE}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${60 * 60 * 12}`,
  ];
  if (secure) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}

export function clearSessionCookie(res) {
  res.setHeader(
    "Set-Cookie",
    `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`
  );
}

/**
 * Request-origin protection for state-changing routes.
 * Allows same-origin / same-site browser calls and non-browser local tools
 * that omit Sec-Fetch-Site but send a matching Origin/Referer to localhost.
 */
export function assertLocalOrigin(req, cfg) {
  const host = cfg.panel.host || "127.0.0.1";
  const configuredPort = cfg.panel.port || 8787;
  const headerHost = String(req.headers.host || "");
  const allowed = new Set([
    `http://${host}:${configuredPort}`,
    `http://127.0.0.1:${configuredPort}`,
    `http://localhost:${configuredPort}`,
  ]);
  // Dynamic listen ports (tests) and actual Host header
  if (headerHost) {
    allowed.add(`http://${headerHost}`);
    if (!headerHost.includes(":")) {
      allowed.add(`http://${headerHost}:${configuredPort}`);
    }
  }
  // Always accept classic loopback hosts with the request host port when present
  const hostPort = headerHost.includes(":") ? headerHost.split(":").pop() : String(configuredPort);
  allowed.add(`http://127.0.0.1:${hostPort}`);
  allowed.add(`http://localhost:${hostPort}`);

  const site = String(req.headers["sec-fetch-site"] || "").toLowerCase();
  if (site && site !== "same-origin" && site !== "same-site" && site !== "none") {
    return { ok: false, error: `Sec-Fetch-Site reddedildi: ${site}` };
  }

  const origin = String(req.headers.origin || "").replace(/\/$/, "");
  if (origin && origin !== "null" && !allowed.has(origin)) {
    // Still allow if origin is loopback with any port (local panel only; IP already loopback-bound)
    try {
      const u = new URL(origin);
      const loopback = u.hostname === "127.0.0.1" || u.hostname === "localhost";
      if (!(loopback && (u.protocol === "http:" || u.protocol === "https:"))) {
        return { ok: false, error: `Origin reddedildi: ${origin}` };
      }
    } catch {
      return { ok: false, error: `Origin reddedildi: ${origin}` };
    }
  }

  const referer = String(req.headers.referer || "");
  if (!origin && referer) {
    try {
      const u = new URL(referer);
      const refOrigin = `${u.protocol}//${u.host}`;
      const loopback = u.hostname === "127.0.0.1" || u.hostname === "localhost";
      if (!allowed.has(refOrigin) && !loopback) {
        return { ok: false, error: `Referer reddedildi: ${refOrigin}` };
      }
    } catch {
      return { ok: false, error: "Referer geçersiz." };
    }
  }

  return { ok: true };
}

export { COOKIE };
