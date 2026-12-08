import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

describe("bot wiring", () => {
  it("uses fail-closed allowlist and manager start/stop", () => {
    const text = fs.readFileSync(path.join(root, "src/bot/telegram-bot.js"), "utf8");
    assert.match(text, /fail-closed|allowed\.length\) return false/);
    assert.match(text, /live_start_obs/);
    assert.match(text, /manager\.start/);
    assert.match(text, /approvalToken/);
  });
});
