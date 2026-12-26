import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const out = path.join(root, "public");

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

const fromEnv = {
  supabaseUrl: process.env.SUPABASE_URL || "",
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY || "",
};

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const entries = ["index.html", "CNAME", "admin", "css", "js", "assets"];
for (const name of entries) {
  const src = path.join(root, name);
  if (!fs.existsSync(src)) continue;
  copyRecursive(src, path.join(out, name));
}

// Prefer host secrets at build time; otherwise keep committed publishable js/env.js.
if (fromEnv.supabaseUrl && fromEnv.supabaseAnonKey) {
  const body = envSource(fromEnv);
  fs.writeFileSync(path.join(out, "js", "env.js"), body, "utf8");
  fs.writeFileSync(path.join(root, "js", "env.js"), body, "utf8");
  console.log("Built public/ with Supabase URL + publishable anon key from env.");
} else {
  console.log("Built public/; kept committed js/env.js (SUPABASE_* unset).");
}
