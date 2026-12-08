import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { interpretStreamHealth } from "../src/obs-client.js";

describe("interpretStreamHealth", () => {
  it("ok when healthy", () => {
    const r = interpretStreamHealth({
      skippedFrames: 1,
      totalFrames: 1000,
      congestion: 0.01,
    });
    assert.equal(r.level, "ok");
  });

  it("warn on skip rate", () => {
    const r = interpretStreamHealth({
      skippedFrames: 80,
      totalFrames: 1000,
      congestion: 0,
    });
    assert.equal(r.level, "warn");
  });

  it("critical on severe congestion", () => {
    const r = interpretStreamHealth({
      skippedFrames: 200,
      totalFrames: 1000,
      congestion: 0.7,
    });
    assert.equal(r.level, "critical");
  });
});
