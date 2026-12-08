#!/usr/bin/env node
/**
 * Create a downloadable ZIP of the Windows project (no node_modules / .env).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = "/opt/cursor/artifacts";
const stamp = new Date().toISOString().slice(0, 10);
const outZip = path.join(outDir, `selenaholic-obs-telegram-windows-${stamp}.zip`);

const include = [
  "setup.bat",
  "start.bat",
  "diagnose.bat",
  "package.json",
  "package-lock.json",
  ".env.example",
  ".gitignore",
  "README.md",
  "KURULUM.md",
  "WINDOWS-TESTLERI.md",
  "config/default.json",
  "src",
  "tests",
  "scripts/cloud-test.mjs",
  "scripts/make-download-zip.mjs",
];

fs.mkdirSync(outDir, { recursive: true });
if (fs.existsSync(outZip)) fs.unlinkSync(outZip);

const existing = include.filter((p) => fs.existsSync(path.join(root, p)));
const result = spawnSync("zip", ["-r", outZip, ...existing, "-x", "*/node_modules/*"], {
  cwd: root,
  encoding: "utf8",
});

if (result.status !== 0) {
  console.error(result.stderr || result.stdout);
  // Fallback: tar.gz if zip missing
  const outTar = outZip.replace(/\.zip$/, ".tar.gz");
  const tar = spawnSync("tar", ["-czf", outTar, ...existing], {
    cwd: root,
    encoding: "utf8",
  });
  if (tar.status !== 0) {
    console.error(tar.stderr || tar.stdout);
    process.exit(1);
  }
  console.log(`Oluşturuldu: ${outTar}`);
  process.exit(0);
}

console.log(`Oluşturuldu: ${outZip}`);
console.log(`Boyut: ${fs.statSync(outZip).size} bayt`);
