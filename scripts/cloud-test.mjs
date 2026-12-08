#!/usr/bin/env node
/**
 * Cloud-safe automated verification suite.
 * Does NOT claim OBS or Telegram live streaming was verified.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const reportPath = "/opt/cursor/artifacts/cloud-test-report.json";

function run(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      cwd: root,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
      ...opts,
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => {
      stdout += d.toString();
      process.stdout.write(d);
    });
    child.stderr.on("data", (d) => {
      stderr += d.toString();
      process.stderr.write(d);
    });
    child.on("close", (code) => resolve({ code, stdout, stderr }));
  });
}

async function main() {
  const report = {
    generatedAt: new Date().toISOString(),
    platform: `${process.platform}/${process.arch}`,
    node: process.version,
    claims: {
      localObsVerified: false,
      telegramLiveStreamVerified: false,
      note:
        "Yalnızca birim/paket testleri çalıştı. OBS ve Telegram canlı yayın Windows'ta doğrulanmalı.",
    },
    steps: [],
  };

  const steps = [
    {
      name: "unit-tests",
      run: () => run("node", ["--test", "tests/rtmp.test.js", "tests/config.test.js", "tests/obs-client.test.js", "tests/telegram.test.js", "tests/bat-files.test.js"]),
    },
    {
      name: "diagnose-cloud",
      run: () => run("node", ["src/diagnose.js"]),
    },
    {
      name: "syntax-check-src",
      run: async () => {
        const files = fs
          .readdirSync(path.join(root, "src"))
          .filter((f) => f.endsWith(".js"))
          .map((f) => path.join("src", f));
        return run("node", ["--check", ...files]);
      },
    },
  ];

  let failed = false;
  for (const step of steps) {
    console.log(`\n===== ${step.name} =====`);
    const result = await step.run();
    report.steps.push({
      name: step.name,
      exitCode: result.code,
      ok: result.code === 0,
    });
    if (result.code !== 0) failed = true;
  }

  report.ok = !failed;
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(`\nRapor yazıldı: ${reportPath}`);
  console.log(
    "KANIT YOK: localObsVerified=false, telegramLiveStreamVerified=false"
  );
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
