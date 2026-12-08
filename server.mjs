import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = __dirname;
const PORT = Number(process.env.PORT || 8765);
const HOST = process.env.HOST || "0.0.0.0";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".sql": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
};

function publicConfig() {
  return {
    supabaseUrl: process.env.SUPABASE_URL || "",
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY || "",
  };
}

function envJs() {
  const cfg = publicConfig();
  return (
    "/* Static publishable Supabase config (URL + anon/publishable key only). */\n" +
    `window.__SELENA_ENV__=${JSON.stringify(cfg)};\n`
  );
}

function writeEnvFile() {
  try {
    fs.writeFileSync(path.join(ROOT, "js", "env.js"), envJs(), "utf8");
  } catch (err) {
    console.warn("Could not write js/env.js:", err.message);
  }
}

function send(res, status, body, type = "text/plain; charset=utf-8") {
  res.writeHead(status, {
    "Content-Type": type,
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function safeJoin(root, reqPath) {
  const decoded = decodeURIComponent(reqPath.split("?")[0]);
  const clean = path.normalize(decoded).replace(/^(\.\.[/\\])+/, "");
  const full = path.join(root, clean);
  if (!full.startsWith(root)) return null;
  return full;
}

// Local preview: rewrite js/env.js only when SUPABASE_* are present.
{
  const cfg = publicConfig();
  if (cfg.supabaseUrl && cfg.supabaseAnonKey) writeEnvFile();
}

const server = http.createServer((req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    const site = req.headers["sec-fetch-site"];
    if (site && site !== "same-origin" && site !== "none") {
      return send(res, 403, "Forbidden");
    }
  }

  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

  // Prefer process env when set; otherwise serve committed static env.js.
  if (url.pathname === "/js/env.js") {
    const cfg = publicConfig();
    if (cfg.supabaseUrl && cfg.supabaseAnonKey) {
      return send(res, 200, envJs(), "text/javascript; charset=utf-8");
    }
  }

  let reqPath = url.pathname;
  if (reqPath.endsWith("/")) reqPath += "index.html";
  if (reqPath === "/admin") reqPath = "/admin/index.html";

  if (
    reqPath === "/supabase/schema.sql" ||
    reqPath === "/README.md" ||
    reqPath === "/server.mjs" ||
    reqPath === "/package.json"
  ) {
    return send(res, 404, "Not found");
  }

  const file = safeJoin(ROOT, reqPath);
  if (!file) return send(res, 400, "Bad path");

  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      return send(res, 404, "Not found");
    }
    const ext = path.extname(file).toLowerCase();
    const type = MIME[ext] || "application/octet-stream";
    res.writeHead(200, { "Content-Type": type });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(file).pipe(res);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`Selena listening on http://${HOST}:${PORT}`);
});
