import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { BroadcastManager } from "../../src/broadcast/manager.js";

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
  async stop() {
    this._running = false;
    return { ok: true };
  }
  status() {
    return { running: this._running, pid: this._running ? 7 : null };
  }
}

describe("BroadcastManager", () => {
  it("runs full start/stop with injected MTProto + ffmpeg", async () => {
    const streamer = new FakeStreamer();
    const discarded = [];
    const manager = new BroadcastManager({
      cfg: {
        broadcast: {
          engine: "ffmpeg",
          title: "Test Yayını",
          captureMode: "url",
          directInputUrl: "https://example.com/a.mp4",
        },
        ffmpeg: { binary: "ffmpeg" },
        telegram: {
          apiId: 1,
          apiHash: "hash",
          session: "sess",
          peer: "@selena",
        },
        obs: { host: "127.0.0.1", port: 4455 },
      },
      streamer,
      mtprotoFactory: () => ({
        connected: false,
        async connect() {
          this.connected = true;
        },
      }),
      prepareLivestream: async () => ({
        rtmp: {
          url: "rtmps://dc4-1.rtmp.t.me/s/",
          key: "SECRETKEY999",
          publishUrl: "rtmps://dc4-1.rtmp.t.me/s/SECRETKEY999",
        },
        call: { id: 1n, accessHash: 2n },
        viewingLink: "https://t.me/selena?voicechat",
        title: "Test Yayını",
      }),
      discardFn: async (_c, call) => {
        discarded.push(call.id);
      },
    });

    const live = await manager.start({ engine: "ffmpeg" });
    assert.equal(live.status, "live");
    assert.equal(live.viewingLink, "https://t.me/selena?voicechat");
    assert.equal(streamer.running, true);
    assert.match(streamer.lastUrl, /SECRETKEY999/);

    const stopped = await manager.stop();
    assert.equal(stopped.status, "idle");
    assert.equal(streamer.running, false);
    assert.deepEqual(discarded, [1n]);
  });

  it("starts OBS engine via injected obsStart", async () => {
    const calls = [];
    const manager = new BroadcastManager({
      cfg: {
        broadcast: { engine: "obs", title: "OBS", captureMode: "monitor" },
        telegram: { apiId: 1, apiHash: "h", session: "s", peer: "@x" },
        obs: { host: "127.0.0.1", port: 4455 },
        ffmpeg: {},
      },
      mtprotoFactory: () => ({
        connected: true,
        async connect() {},
      }),
      prepareLivestream: async () => ({
        rtmp: { url: "rtmps://dc4-1.rtmp.t.me/s/", key: "K", publishUrl: "rtmps://dc4-1.rtmp.t.me/s/K" },
        call: { id: 9n, accessHash: 8n },
        viewingLink: "https://t.me/x",
        title: "OBS",
      }),
      obsStart: async (_cfg, rtmp) => {
        calls.push(rtmp.key);
        return { ok: true, engine: "obs", status: { active: true } };
      },
      obsStop: async () => ({ ok: true }),
      discardFn: async () => {},
      streamer: new FakeStreamer(),
    });

    const live = await manager.start({ engine: "obs" });
    assert.equal(live.status, "live");
    assert.deepEqual(calls, ["K"]);
    await manager.stop();
  });
});
