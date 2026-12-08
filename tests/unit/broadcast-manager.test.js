import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { BroadcastManager } from "../../src/broadcast/manager.js";
import { CaptureApprovalGate } from "../../src/broadcast/approval.js";
import { PUBLIC_FALLBACK_VIEWING_LINK } from "../../src/mtproto/client.js";

class FakeStreamer extends EventEmitter {
  constructor() {
    super();
    this._running = false;
    this.lastUrl = null;
  }
  get running() {
    return this._running;
  }
  start(_cfg, publishUrl) {
    this._running = true;
    this.lastUrl = publishUrl;
    return { ok: true, pid: 7, engine: "ffmpeg" };
  }
  async waitUntilHealthy() {
    if (!this._running) throw new Error("not healthy");
    return { ok: true };
  }
  async stop() {
    this._running = false;
    return { ok: true };
  }
  status() {
    return { running: this._running, pid: this._running ? 7 : null };
  }
}

describe("BroadcastManager hardened", () => {
  it("requires approval for monitor capture and verifies before LIVE", async () => {
    const streamer = new FakeStreamer();
    const discarded = [];
    const gate = new CaptureApprovalGate();
    const manager = new BroadcastManager({
      cfg: {
        broadcast: {
          engine: "ffmpeg",
          title: "Test",
          captureMode: "monitor",
          monitorIndex: 0,
          audioDevice: "Mic",
        },
        ffmpeg: { binary: "ffmpeg", size: "1920x1080" },
        telegram: { apiId: 1, apiHash: "h", session: "s", peer: "@SelenaCanliTV" },
        obs: { host: "127.0.0.1", port: 4455, sceneName: "SelenaLive" },
      },
      streamer,
      approvalGate: gate,
      mtprotoFactory: () => ({ connected: true, connect: async () => {} }),
      prepareLivestream: async () => ({
        rtmp: {
          url: "rtmps://dc4-1.rtmp.t.me/s/",
          key: "SECRET",
          publishUrl: "rtmps://dc4-1.rtmp.t.me/s/SECRET",
        },
        call: { id: 1n, accessHash: 2n },
        viewingLink: null,
        title: "Test",
      }),
      discardFn: async (_c, call) => discarded.push(call.id),
      verifyLive: async () => ({ ok: true, method: "test" }),
    });

    await assert.rejects(() => manager.start({ engine: "ffmpeg" }), /önizleme|onay/i);

    const preview = manager.createCapturePreview({ engine: "ffmpeg" });
    manager.approveCapture(preview.token);
    const live = await manager.start({
      engine: "ffmpeg",
      approvalToken: preview.token,
    });
    assert.equal(live.status, "live");
    assert.equal(live.mediaVerified, true);
    assert.equal(live.viewingLink, PUBLIC_FALLBACK_VIEWING_LINK);
    assert.equal(streamer.running, true);

    // Simulate ffmpeg crash cleanup
    streamer._running = false;
    streamer.emit("exit", { code: 1 });
    await new Promise((r) => setTimeout(r, 20));
    await manager.stop();
    assert.equal(manager.state.status, "idle");
  });

  it("does not mark LIVE when verification fails and rolls back call", async () => {
    const discarded = [];
    const streamer = new FakeStreamer();
    const gate = new CaptureApprovalGate();
    const manager = new BroadcastManager({
      cfg: {
        broadcast: { engine: "ffmpeg", captureMode: "url", directInputUrl: "https://x" },
        ffmpeg: {},
        telegram: { apiId: 1, apiHash: "h", session: "s", peer: "@x" },
        obs: {},
      },
      streamer,
      approvalGate: gate,
      mtprotoFactory: () => ({ connected: true, connect: async () => {} }),
      prepareLivestream: async () => ({
        rtmp: { url: "rtmps://dc4-1.rtmp.t.me/s/", key: "K", publishUrl: "rtmps://dc4-1.rtmp.t.me/s/K" },
        call: { id: 9n, accessHash: 8n },
        viewingLink: "https://t.me/x",
        title: "T",
      }),
      discardFn: async (_c, call) => discarded.push(String(call.id)),
      verifyLive: async () => ({ ok: false, error: "no media" }),
    });

    await assert.rejects(
      () => manager.start({ engine: "ffmpeg" }),
      /no media|doğrulanamadı/i
    );
    assert.deepEqual(discarded, ["9"]);
    assert.equal(manager.state.status, "error");
    assert.equal(streamer.running, false);
  });

  it("refuses to stop unrelated OBS stream when not owned", async () => {
    const stops = [];
    const manager = new BroadcastManager({
      cfg: {
        broadcast: { engine: "obs", captureMode: "url", directInputUrl: "https://x" },
        telegram: { apiId: 1, apiHash: "h", session: "s", peer: "@x" },
        obs: {},
        ffmpeg: {},
      },
      streamer: new FakeStreamer(),
      mtprotoFactory: () => ({ connected: true, connect: async () => {} }),
      prepareLivestream: async () => ({
        rtmp: { url: "rtmps://a/s/", key: "K", publishUrl: "rtmps://a/s/K" },
        call: { id: 1n, accessHash: 2n },
        viewingLink: PUBLIC_FALLBACK_VIEWING_LINK,
      }),
      obsStart: async () => ({
        ok: false,
        error: "OBS zaten yayın yapıyor",
        ownedStream: false,
      }),
      obsStop: async (_c, opts) => {
        stops.push(opts);
        return { ok: true, skipped: !opts.ownedStream };
      },
      discardFn: async () => {},
      verifyLive: async () => ({ ok: true }),
    });

    await assert.rejects(() => manager.start({ engine: "obs" }), /OBS/);
    assert.equal(stops.length, 0);
  });
});
