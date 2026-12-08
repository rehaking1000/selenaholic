import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./paths.js";

const STORE_PATH = path.join(ROOT, "data", "credentials.enc");
const ALGO = "aes-256-gcm";

function deriveKey(secret) {
  return crypto.scryptSync(String(secret || ""), "selenaholic-tg-live-v1", 32);
}

export function ensureDataDir() {
  fs.mkdirSync(path.join(ROOT, "data"), { recursive: true });
}

/**
 * Encrypt a JSON-serializable object to data/credentials.enc
 */
export function saveSecureCredentials(secret, payload) {
  if (!secret || String(secret).length < 16) {
    throw new Error("PANEL_SECRET en az 16 karakter olmalı.");
  }
  ensureDataDir();
  const iv = crypto.randomBytes(12);
  const key = deriveKey(secret);
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  const plain = Buffer.from(JSON.stringify(payload), "utf8");
  const enc = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  const blob = Buffer.concat([
    Buffer.from("SL1"),
    iv,
    tag,
    enc,
  ]);
  fs.writeFileSync(STORE_PATH, blob);
  return { path: STORE_PATH, bytes: blob.length };
}

export function loadSecureCredentials(secret) {
  if (!fs.existsSync(STORE_PATH)) return null;
  if (!secret || String(secret).length < 16) {
    throw new Error("PANEL_SECRET olmadan şifreli depo açılamaz.");
  }
  const blob = fs.readFileSync(STORE_PATH);
  if (blob.length < 3 + 12 + 16 || blob.subarray(0, 3).toString() !== "SL1") {
    throw new Error("credentials.enc bozuk veya tanınmıyor.");
  }
  const iv = blob.subarray(3, 15);
  const tag = blob.subarray(15, 31);
  const data = blob.subarray(31);
  const key = deriveKey(secret);
  const decipher = crypto.createDecipheriv(ALGO, key, iv);
  decipher.setAuthTag(tag);
  const plain = Buffer.concat([decipher.update(data), decipher.final()]);
  return JSON.parse(plain.toString("utf8"));
}

export function secureStoreExists() {
  return fs.existsSync(STORE_PATH);
}

export function mergeCredentials(secret, patch) {
  const current = loadSecureCredentials(secret) || {};
  const next = { ...current, ...patch, updatedAt: new Date().toISOString() };
  saveSecureCredentials(secret, next);
  return next;
}

/** Redact for API responses */
export function publicCredentialStatus(creds) {
  if (!creds) {
    return {
      hasStore: false,
      hasApiId: false,
      hasApiHash: false,
      hasSession: false,
      hasBotToken: false,
      peer: "",
    };
  }
  return {
    hasStore: true,
    hasApiId: Boolean(creds.apiId),
    hasApiHash: Boolean(creds.apiHash),
    hasSession: Boolean(creds.session),
    hasBotToken: Boolean(creds.botToken),
    peer: creds.peer || "",
    phoneHint: creds.phone
      ? `${String(creds.phone).slice(0, 3)}***`
      : "",
  };
}
