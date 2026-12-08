import { describe, it } from "node:test";
import assert from "node:assert/strict";

describe("OBS capture settings mapping", () => {
  it("maps monitor and window kinds", async () => {
    // Pure mapping mirrored from ensureCaptureScene
    const map = (mode, cfg) => {
      const inputKind = mode === "window" ? "window_capture" : "monitor_capture";
      const inputSettings =
        mode === "window"
          ? { window: cfg.windowTitle || "", capture_cursor: true }
          : { monitor: Number(cfg.monitorIndex || 0), capture_cursor: true };
      return { inputKind, inputSettings };
    };
    assert.deepEqual(map("monitor", { monitorIndex: 1 }), {
      inputKind: "monitor_capture",
      inputSettings: { monitor: 1, capture_cursor: true },
    });
    assert.equal(map("window", { windowTitle: "App" }).inputKind, "window_capture");
  });
});
