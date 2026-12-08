import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

describe("bot wiring", () => {
  it("telegram-bot defines start/stop callback data", () => {
    const text = fs.readFileSync(
      path.join(root, "src/bot/telegram-bot.js"),
      "utf8"
    );
    assert.match(text, /live_start_obs/);
    assert.match(text, /live_start_ffmpeg/);
    assert.match(text, /live_stop/);
    assert.match(text, /manager\.start/);
    assert.match(text, /manager\.stop/);
  });

  it("panel can trigger broadcast APIs", () => {
    const text = fs.readFileSync(
      path.join(root, "panel/public/app.js"),
      "utf8"
    );
    assert.match(text, /\/api\/broadcast\/start/);
    assert.match(text, /\/api\/broadcast\/stop/);
  });
});
