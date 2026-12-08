import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { BroadcastManager } from "../../src/broadcast/manager.js";
import { createPanelServer } from "../../src/panel/server.js";

class FakeStreamer extends EventEmitter {
  get running() {
    return false;
  }
  status() {
    return { running: false };
  }
  async stop() {
    return { ok: true };
  }
}

describe("panel auth smoke", () => {
  let server;
  let base;
  const secret = "panel-smoke-secret!!";

  before(async () => {
    const cfg = {
      panel: { host: "127.0.0.1", port: 0, secret },
      broadcast: {
        engine: "ffmpeg",
        captureMode: "url",
        directInputUrl: "https://example.com/a.mp4",
        title: "Smoke",
        monitorIndex: 0,
        windowTitle: "",
        audioDevice: "",
      },
      telegram: {
        peer: "@SelenaCanliTV",
        botToken: "",
        apiId: null,
        apiHash: "",
        session: "",
        allowedUserIds: [1],
      },
      obs: { host: "127.0.0.1", port: 4455 },
      ffmpeg: { size: "1920x1080" },
    };
    const manager = new BroadcastManager({
      cfg,
      streamer: new FakeStreamer(),
      mtprotoFactory: () => ({ connected: true, connect: async () => {} }),
    });
    const app = createPanelServer({ cfg, manager });
    server = await new Promise((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    base = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    if (server) await new Promise((r) => server.close(r));
  });

  it("blocks start without auth", async () => {
    const res = await fetch(`${base}/api/broadcast/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: base },
      body: "{}",
    });
    assert.equal(res.status, 401);
  });

  function cookieFrom(res) {
    const list =
      typeof res.headers.getSetCookie === "function"
        ? res.headers.getSetCookie()
        : [];
    if (list.length) return list.map((c) => c.split(";")[0]).join("; ");
    const raw = res.headers.get("set-cookie");
    return raw ? raw.split(",")[0].split(";")[0].trim() : "";
  }

  it("login then preview/approve flow", async () => {
    const login = await fetch(`${base}/api/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: base,
        Host: base.replace("http://", ""),
      },
      body: JSON.stringify({ secret }),
    });
    assert.equal(login.status, 200);
    const cookie = cookieFrom(login);
    assert.ok(cookie.includes("selena_panel_session"));
    const preview = await fetch(`${base}/api/preview`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: base,
        Cookie: cookie,
      },
      body: JSON.stringify({ engine: "ffmpeg", captureMode: "monitor" }),
    });
    const pdata = await preview.json();
    assert.equal(preview.status, 200, JSON.stringify(pdata));
    const approve = await fetch(`${base}/api/preview/approve`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: base,
        Cookie: cookie,
      },
      body: JSON.stringify({ token: pdata.preview.token }),
    });
    assert.equal(approve.status, 200);
  });

  it("rejects cross-site origin", async () => {
    const login = await fetch(`${base}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: base },
      body: JSON.stringify({ secret }),
    });
    assert.equal(login.status, 200);
    const cookie = cookieFrom(login);
    const res = await fetch(`${base}/api/broadcast/stop`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://evil.example",
        "Sec-Fetch-Site": "cross-site",
        Cookie: cookie,
      },
      body: "{}",
    });
    assert.equal(res.status, 403);
  });
});
