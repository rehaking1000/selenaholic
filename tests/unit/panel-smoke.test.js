import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { BroadcastManager } from "../../src/broadcast/manager.js";
import { createPanelServer } from "../../src/panel/server.js";
import { EventEmitter } from "node:events";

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

describe("panel smoke", () => {
  let server;
  let base;

  before(async () => {
    const cfg = {
      panel: { host: "127.0.0.1", port: 0, secret: "panel-smoke-secret!!" },
      broadcast: {
        engine: "ffmpeg",
        captureMode: "url",
        directInputUrl: "https://example.com/a.mp4",
        title: "Smoke",
        monitorIndex: 0,
        windowTitle: "",
      },
      telegram: {
        peer: "",
        botToken: "",
        apiId: null,
        apiHash: "",
        session: "",
        allowedUserIds: [],
      },
      obs: { host: "127.0.0.1", port: 4455 },
      ffmpeg: {},
    };
    const manager = new BroadcastManager({
      cfg,
      streamer: new FakeStreamer(),
      mtprotoFactory: () => ({ connected: true, connect: async () => {} }),
      prepareLivestream: async () => {
        throw new Error("should not run in status");
      },
    });
    const app = createPanelServer({ cfg, manager });
    server = await new Promise((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    const { port } = server.address();
    base = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    if (server) await new Promise((r) => server.close(r));
  });

  it("GET /api/status", async () => {
    const res = await fetch(`${base}/api/status`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.broadcast.status, "idle");
    assert.equal(data.claims.localObsVerified, false);
  });

  it("serves control panel html", async () => {
    const res = await fetch(`${base}/`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /SELENA LIVE/);
    assert.match(html, /Yayını Başlat/);
  });
});
