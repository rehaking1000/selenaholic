import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isAllowed } from "../../src/bot/telegram-bot.js";

describe("bot fail-closed auth", () => {
  it("denies everyone when allowlist empty", () => {
    assert.equal(isAllowed({ telegram: { allowedUserIds: [] } }, { from: { id: 1 } }), false);
  });

  it("allows listed user only", () => {
    const cfg = { telegram: { allowedUserIds: [42, 99] } };
    assert.equal(isAllowed(cfg, { from: { id: 42 } }), true);
    assert.equal(isAllowed(cfg, { from: { id: 7 } }), false);
    assert.equal(isAllowed(cfg, { from: null }), false);
  });
});
