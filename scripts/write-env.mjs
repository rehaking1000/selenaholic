import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const out = path.join(root, "js", "env.js");

// Publishable client config only — never service-role / secret keys.
const cfg = {
  supabaseUrl: process.env.SUPABASE_URL || "",
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY || "",
};

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(
  out,
  "/* Static publishable Supabase config (URL + anon/publishable key only). */\n" +
    `window.__SELENA_ENV__=${JSON.stringify(cfg)};\n`,
  "utf8"
);

const ok = Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey);
console.log(
  ok
    ? "Wrote js/env.js with Supabase URL + anon key."
    : "Wrote js/env.js with empty Supabase config (env vars unset)."
);
