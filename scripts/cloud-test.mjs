#!/usr/bin/env node
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const reportPath = "/opt/cursor/artifacts/cloud-test-report.json";

function run(cmd, args) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      cwd: root,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => {
      stdout += d;
      process.stdout.write(d);
    });
    child.stderr.on("data", (d) => {
      stderr += d;
      process.stderr.write(d);
    });
    child.on("close", (code) => resolve({ code, stdout, stderr }));
  });
}

async function main() {
  // Ensure diagnose can validate PANEL_SECRET in cloud without user .env
  const envPath = path.join(root, ".env");
  if (!fs.existsSync(envPath)) {
    fs.writeFileSync(
      envPath,
      [
        "PANEL_SECRET=cloud-test-secret-key-ok",
        "PANEL_HOST=127.0.0.1",
        "PANEL_PORT=8787",
        "BROADCAST_ENGINE=ffmpeg",
        "CAPTURE_MODE=url",
        "DIRECT_INPUT_URL=https://example.com/x.mp4",
        "TELEGRAM_ALLOWED_USER_IDS=1",
        "TELEGRAM_PEER=@SelenaCanliTV",
        "SELENA_ALLOW_SYNTHETIC_FFMPEG=1",
        "",
      ].join("\n"),
      "utf8"
    );
  }

  const report = {
    generatedAt: new Date().toISOString(),
    platform: `${process.platform}/${process.arch}`,
    node: process.version,
    kind: "automated-unit-and-smoke",
    claims: {
      localObsVerified: false,
      telegramLiveStreamVerified: false,
      note:
        "Otomatik testler birim/smoke düzeyindedir. Gerçek OBS/Telegram yayın entegrasyonu WINDOWS-TESTLERI.md kapsamındadır.",
    },
    steps: [],
  };

  const unitFiles = fs
    .readdirSync(path.join(root, "tests", "unit"))
    .filter((f) => f.endsWith(".test.js"))
    .map((f) => path.join("tests", "unit", f));

  const steps = [
    { name: "unit-tests", args: ["--test", ...unitFiles] },
    {
      name: "syntax-check",
      args: [
        "--check",
        "src/app.js",
        "src/broadcast/manager.js",
        "src/mtproto/client.js",
        "src/ffmpeg/streamer.js",
        "src/obs/capture.js",
        "src/bot/telegram-bot.js",
        "src/panel/server.js",
        "src/secure-store.js",
      ],
    },
    { name: "diagnose-cloud", args: ["src/diagnose.js"] },
  ];

  let failed = false;
  for (const step of steps) {
    console.log(`\n===== ${step.name} =====`);
    const result = await run("node", step.args);
    report.steps.push({ name: step.name, exitCode: result.code, ok: result.code === 0 });
    if (result.code !== 0) failed = true;
  }

  report.ok = !failed;
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(`\nRapor: ${reportPath}`);
  console.log("KANIT YOK: localObsVerified=false, telegramLiveStreamVerified=false");
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
