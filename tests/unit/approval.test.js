import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { CaptureApprovalGate } from "../../src/broadcast/approval.js";

describe("capture approval gate", () => {
  it("requires approve before consume", () => {
    const gate = new CaptureApprovalGate();
    const p = gate.createPreview({
      engine: "obs",
      captureMode: "monitor",
      monitorIndex: 0,
    });
    assert.throws(() => gate.consume(p.token), /onaylanmadı|Onay/i);
    gate.approve(p.token);
    const used = gate.consume(p.token, { engine: "obs", captureMode: "monitor" });
    assert.equal(used.approved, true);
    assert.throws(() => gate.consume(p.token), /önizleme|onay/i);
  });
});
