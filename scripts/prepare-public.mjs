import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const out = path.join(root, "public");

// Publishable client config only — never service-role / secret keys.
const cfg = {
  supabaseUrl: process.env.SUPABASE_URL || "",
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY || "",
};

function envSource(config) {
  return (
    "/* Static publishable Supabase config (URL + anon/publishable key only). */\n" +
    `window.__SELENA_ENV__=${JSON.stringify(config)};\n`
  );
}

function copyRecursive(src, dest) {
  const st = fs.statSync(src);
  if (st.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const name of fs.readdirSync(src)) {
      copyRecursive(path.join(src, name), path.join(dest, name));
    }
    return;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const entries = ["index.html", "CNAME", "admin", "css", "js", "assets"];
for (const name of entries) {
  const src = path.join(root, name);
  if (!fs.existsSync(src)) continue;
  copyRecursive(src, path.join(out, name));
}

const envJs = envSource(cfg);
fs.writeFileSync(path.join(out, "js", "env.js"), envJs, "utf8");

// Keep repo-root env.js in sync when secrets are present (GitHub Pages / static hosts).
if (cfg.supabaseUrl && cfg.supabaseAnonKey) {
  fs.writeFileSync(path.join(root, "js", "env.js"), envJs, "utf8");
}

const ok = Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey);
console.log(
  ok
    ? "Built public/ with Supabase URL + publishable anon key."
    : "Built public/ with empty Supabase config (SUPABASE_* unset)."
);
