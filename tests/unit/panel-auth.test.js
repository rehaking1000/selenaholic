import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  derivePanelToken,
  isAuthenticated,
  assertLocalOrigin,
} from "../../src/auth/panel-auth.js";

describe("panel auth + origin", () => {
  it("authenticates via session cookie", () => {
    const secret = "panel-smoke-secret!!";
    const token = derivePanelToken(secret);
    const req = { headers: { cookie: `selena_panel_session=${token}` } };
    assert.equal(isAuthenticated(req, secret), true);
    assert.equal(isAuthenticated({ headers: {} }, secret), false);
  });

  it("rejects cross-site Sec-Fetch-Site", () => {
    const cfg = { panel: { host: "127.0.0.1", port: 8787 } };
    const bad = assertLocalOrigin(
      { headers: { "sec-fetch-site": "cross-site", origin: "https://evil.example" }, method: "POST" },
      cfg
    );
    assert.equal(bad.ok, false);
    const good = assertLocalOrigin(
      {
        headers: {
          "sec-fetch-site": "same-origin",
          origin: "http://127.0.0.1:8787",
        },
        method: "POST",
      },
      cfg
    );
    assert.equal(good.ok, true);
  });
});
