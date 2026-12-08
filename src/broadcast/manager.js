import { EventEmitter } from "node:events";
import {
  createMtprotoClient,
  connectMtproto,
  prepareTelegramLivestream,
  discardLivestream,
  buildPublishUrl,
} from "../mtproto/client.js";
import { obsStartBroadcast, obsStopBroadcast } from "../obs/capture.js";
import { defaultStreamer } from "../ffmpeg/streamer.js";

/**
 * Orchestrates: MTProto livestream create → RTMP publish (OBS or FFmpeg) → viewing link.
 */
export class BroadcastManager extends EventEmitter {
  constructor({
    cfg,
    streamer = defaultStreamer,
    mtprotoFactory = createMtprotoClient,
    prepareLivestream = prepareTelegramLivestream,
    discardFn = discardLivestream,
    obsStart = obsStartBroadcast,
    obsStop = obsStopBroadcast,
  } = {}) {
    super();
    this.cfg = cfg;
    this.streamer = streamer;
    this.mtprotoFactory = mtprotoFactory;
    this.prepareLivestream = prepareLivestream;
    this.discardFn = discardFn;
    this.obsStart = obsStart;
    this.obsStop = obsStop;
    this.state = {
      status: "idle", // idle | starting | live | stopping | error
      engine: cfg.broadcast.engine,
      viewingLink: null,
      title: null,
      call: null,
      rtmp: null,
      startedAt: null,
      error: null,
      transport: null,
    };
    this._client = null;
  }

  getSnapshot() {
    return {
      ...this.state,
      rtmp: this.state.rtmp
        ? {
            url: this.state.rtmp.url,
            keyRedacted: this.state.rtmp.key
              ? `${String(this.state.rtmp.key).slice(0, 2)}***`
              : null,
            publishUrlRedacted: this.state.rtmp.publishUrl
              ? String(this.state.rtmp.publishUrl).replace(/\/s\/[^/]+/i, "/s/***")
              : null,
          }
        : null,
      call: this.state.call
        ? { id: String(this.state.call.id), hasAccessHash: true }
        : null,
      ffmpeg: this.streamer.status(),
    };
  }

  async _getClient() {
    if (this._client?.connected) return this._client;
    const { apiId, apiHash, session } = this.cfg.telegram;
    if (!apiId || !apiHash || !session) {
      throw new Error(
        "MTProto oturumu eksik. PANEL_SECRET ile kimlik bilgisi kaydedin veya npm run auth çalıştırın."
      );
    }
    this._client = this.mtprotoFactory({ apiId, apiHash, session });
    await connectMtproto(this._client);
    return this._client;
  }

  /**
   * Start full pipeline.
   */
  async start({ title, engine, revoke = false } = {}) {
    if (this.state.status === "live" || this.state.status === "starting") {
      throw new Error("Yayın zaten devam ediyor veya başlatılıyor.");
    }
    this.state.status = "starting";
    this.state.error = null;
    this.state.title = title || this.cfg.broadcast.title || "Selena Canlı Yayın";
    this.state.engine = engine || this.cfg.broadcast.engine || "obs";
    this.emit("status", this.getSnapshot());

    try {
      const peer = this.cfg.telegram.peer;
      if (!peer) throw new Error("TELEGRAM_PEER ayarlı değil.");

      const client = await this._getClient();
      const prepared = await this.prepareLivestream(client, peer, {
        title: this.state.title,
        revoke,
      });

      this.state.rtmp = prepared.rtmp;
      this.state.call = prepared.call;
      this.state.viewingLink = prepared.viewingLink;

      const publishUrl =
        prepared.rtmp.publishUrl ||
        buildPublishUrl(prepared.rtmp.url, prepared.rtmp.key);

      let transport;
      if (this.state.engine === "ffmpeg") {
        transport = this.streamer.start(this.cfg, publishUrl);
      } else {
        transport = await this.obsStart(this.cfg, prepared.rtmp);
        if (transport.ok === false) {
          throw new Error(transport.error || "OBS yayını başlatılamadı.");
        }
      }

      this.state.transport = transport;
      this.state.status = "live";
      this.state.startedAt = new Date().toISOString();
      this.emit("live", this.getSnapshot());
      this.emit("status", this.getSnapshot());
      return this.getSnapshot();
    } catch (err) {
      this.state.status = "error";
      this.state.error = err.message || String(err);
      // Best-effort cleanup of partial start
      try {
        await this.streamer.stop();
      } catch {
        /* ignore */
      }
      this.emit("error", err);
      this.emit("status", this.getSnapshot());
      throw err;
    }
  }

  async stop() {
    if (this.state.status === "idle") {
      return this.getSnapshot();
    }
    this.state.status = "stopping";
    this.emit("status", this.getSnapshot());

    const errors = [];
    try {
      if (this.state.engine === "ffmpeg" || this.streamer.running) {
        await this.streamer.stop();
      }
    } catch (err) {
      errors.push(`FFmpeg: ${err.message}`);
    }

    try {
      if (this.state.engine === "obs") {
        await this.obsStop(this.cfg);
      }
    } catch (err) {
      errors.push(`OBS: ${err.message}`);
    }

    try {
      if (this.state.call && this._client) {
        await this.discardFn(this._client, this.state.call);
      }
    } catch (err) {
      errors.push(`MTProto discard: ${err.message}`);
    }

    this.state.status = "idle";
    this.state.call = null;
    this.state.rtmp = null;
    this.state.viewingLink = null;
    this.state.transport = null;
    this.state.startedAt = null;
    this.state.error = errors.length ? errors.join("; ") : null;
    this.emit("stopped", this.getSnapshot());
    this.emit("status", this.getSnapshot());
    return this.getSnapshot();
  }
}
