#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = "/opt/cursor/artifacts";
const stamp = new Date().toISOString().slice(0, 10);
const outZip = path.join(outDir, `selenaholic-telegram-live-windows-${stamp}.zip`);

const include = [
  "setup.bat",
  "start.bat",
  "stop.bat",
  "diagnose.bat",
  "panel.bat",
  "package.json",
  "package-lock.json",
  ".env.example",
  ".gitignore",
  "README.md",
  "KURULUM.md",
  "WINDOWS-TESTLERI.md",
  "TEST-MATRISI.md",
  "GEREKSINIM-DENETIMI.md",
  "INDIR.md",
  "config",
  "src",
  "panel",
  "tests",
  "scripts",
  "data/.gitkeep",
];

fs.mkdirSync(outDir, { recursive: true });
for (const old of fs.readdirSync(outDir)) {
  if (/selenaholic-.*windows.*\.(zip|tar\.gz)$/i.test(old)) {
    fs.unlinkSync(path.join(outDir, old));
  }
}

const existing = include.filter((p) => fs.existsSync(path.join(root, p)));
const result = spawnSync(
  "zip",
  ["-r", outZip, ...existing, "-x", "*/node_modules/*", "*/data/credentials.enc", "*/.env"],
  { cwd: root, encoding: "utf8" }
);

if (result.status !== 0) {
  console.error(result.stderr || result.stdout);
  const outTar = outZip.replace(/\.zip$/, ".tar.gz");
  const tar = spawnSync("tar", ["-czf", outTar, ...existing], {
    cwd: root,
    encoding: "utf8",
  });
  if (tar.status !== 0) {
    console.error(tar.stderr || tar.stdout);
    process.exit(1);
  }
  console.log(outTar);
  process.exit(0);
}

// Also write a stable name for easy download
const stable = path.join(outDir, "selenaholic-telegram-live-windows.zip");
fs.copyFileSync(outZip, stable);
console.log(outZip);
console.log(stable);
console.log(`Boyut: ${fs.statSync(outZip).size} bayt`);
