import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

describe("Windows packaging", () => {
  for (const name of ["setup.bat", "start.bat", "diagnose.bat", "panel.bat"]) {
    it(`${name} exists`, () => {
      assert.ok(fs.existsSync(path.join(root, name)));
    });
  }

  it("Turkish docs exist", () => {
    for (const name of ["KURULUM.md", "WINDOWS-TESTLERI.md", "TEST-MATRISI.md"]) {
      assert.ok(fs.existsSync(path.join(root, name)));
    }
  });

  it("requirement modules exist", () => {
    const files = [
      "src/mtproto/client.js",
      "src/ffmpeg/streamer.js",
      "src/obs/capture.js",
      "src/bot/telegram-bot.js",
      "src/broadcast/manager.js",
      "src/secure-store.js",
      "panel/public/index.html",
    ];
    for (const f of files) assert.ok(fs.existsSync(path.join(root, f)), f);
  });
});
