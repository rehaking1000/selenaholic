#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./paths.js";
import { loadEnvFile } from "./load-env.js";

loadEnvFile(ROOT);
const host = process.env.PANEL_HOST || "127.0.0.1";
const port = process.env.PANEL_PORT || "8787";
const secret = process.env.PANEL_SECRET || "";
const base = `http://${host}:${port}`;

if (!secret || secret.length < 16) {
  console.error("PANEL_SECRET eksik/kısa (.env).");
  process.exit(2);
}

function cookieFromResponse(res) {
  if (typeof res.headers.getSetCookie === "function") {
    return res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  }
  const raw = res.headers.get("set-cookie");
  return raw ? raw.split(",").map((c) => c.split(";")[0].trim()).join("; ") : "";
}

const login = await fetch(`${base}/api/login`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Origin: base,
  },
  body: JSON.stringify({ secret }),
});
if (!login.ok) {
  const t = await login.text();
  console.error("Panel girişi başarısız:", t);
  process.exit(3);
}
const cookie = cookieFromResponse(login);
const stop = await fetch(`${base}/api/broadcast/stop`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Origin: base,
    Cookie: cookie,
  },
  body: "{}",
});
const text = await stop.text();
console.log(text);
if (!stop.ok) process.exit(4);
console.log("Yayın durdurma isteği tamam.");
