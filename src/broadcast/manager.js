import { EventEmitter } from "node:events";
import {
  createMtprotoClient,
  connectMtproto,
  prepareTelegramLivestream,
  discardLivestream,
  buildPublishUrl,
  PUBLIC_FALLBACK_VIEWING_LINK,
} from "../mtproto/client.js";
import { obsStartBroadcast, obsStopBroadcast } from "../obs/capture.js";
import { defaultStreamer } from "../ffmpeg/streamer.js";
import {
  CaptureApprovalGate,
  requiresCaptureApproval,
} from "./approval.js";

/**
 * Orchestrates: approval → MTProto livestream → RTMP publish → verified LIVE.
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
    approvalGate = new CaptureApprovalGate(),
    verifyLive = null,
  } = {}) {
    super();
    this.cfg = cfg;
    this.streamer = streamer;
    this.mtprotoFactory = mtprotoFactory;
    this.prepareLivestream = prepareLivestream;
    this.discardFn = discardFn;
    this.obsStart = obsStart;
    this.obsStop = obsStop;
    this.approvalGate = approvalGate;
    this.verifyLive = verifyLive || defaultVerifyLive;
    this._lock = false;
    this._ffmpegExitHandler = null;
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
      ownedObsStream: false,
      previousObsScene: null,
      mediaVerified: false,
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
      approval: this.approvalGate.getStatus(),
      fallbackViewingLink: PUBLIC_FALLBACK_VIEWING_LINK,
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

  createCapturePreview({ engine } = {}) {
    const captureMode = this.cfg.broadcast.captureMode || "monitor";
    return this.approvalGate.createPreview({
      engine: engine || this.cfg.broadcast.engine,
      captureMode,
      monitorIndex: this.cfg.broadcast.monitorIndex,
      windowTitle: this.cfg.broadcast.windowTitle,
    });
  }

  approveCapture(token) {
    return this.approvalGate.approve(token);
  }

  async start({ title, engine, revoke = false, approvalToken } = {}) {
    if (this._lock) throw new Error("Başka bir yayın işlemi sürüyor.");
    if (this.state.status === "live" || this.state.status === "starting") {
      throw new Error("Yayın zaten devam ediyor veya başlatılıyor.");
    }

    this._lock = true;
    this.state.status = "starting";
    this.state.error = null;
    this.state.mediaVerified = false;
    this.state.ownedObsStream = false;
    this.state.previousObsScene = null;
    this.state.title = title || this.cfg.broadcast.title || "Selena Canlı Yayın";
    this.state.engine = engine || this.cfg.broadcast.engine || "obs";
    this.emit("status", this.getSnapshot());

    let prepared = null;
    try {
      const captureMode = this.cfg.broadcast.captureMode || "monitor";
      if (requiresCaptureApproval(captureMode)) {
        this.approvalGate.consume(approvalToken, {
          engine: this.state.engine,
          captureMode,
        });
      }

      const peer = this.cfg.telegram.peer;
      if (!peer) throw new Error("TELEGRAM_PEER ayarlı değil.");

      const client = await this._getClient();
      prepared = await this.prepareLivestream(client, peer, {
        title: this.state.title,
        revoke,
      });

      this.state.rtmp = prepared.rtmp;
      this.state.call = prepared.call;
      this.state.viewingLink =
        prepared.viewingLink || PUBLIC_FALLBACK_VIEWING_LINK;

      const publishUrl =
        prepared.rtmp.publishUrl ||
        buildPublishUrl(prepared.rtmp.url, prepared.rtmp.key);

      let transport;
      if (this.state.engine === "ffmpeg") {
        if (this.streamer.running) {
          throw new Error("FFmpeg zaten çalışıyor.");
        }
        transport = this.streamer.start(this.cfg, publishUrl, {
          allowSynthetic: process.env.SELENA_ALLOW_SYNTHETIC_FFMPEG === "1",
        });
        this._attachFfmpegWatchdog();
        await this.streamer.waitUntilHealthy({ timeoutMs: 10000, settleMs: 1500 });
      } else {
        transport = await this.obsStart(this.cfg, prepared.rtmp);
        if (transport.ok === false) {
          throw new Error(transport.error || "OBS yayını başlatılamadı.");
        }
        this.state.ownedObsStream = Boolean(transport.ownedStream);
        this.state.previousObsScene = transport.previousScene || null;
        if (!this.state.ownedObsStream) {
          throw new Error(
            transport.error || "OBS yayını bu uygulama tarafından sahiplenilmedi."
          );
        }
      }

      // Encoder up is not enough — verify media/stream signal before LIVE
      const verified = await this.verifyLive({
        engine: this.state.engine,
        streamer: this.streamer,
        transport,
        call: this.state.call,
        client: this._client,
        cfg: this.cfg,
      });
      if (!verified?.ok) {
        throw new Error(
          verified?.error ||
            "Telegram medya/yayın sinyali doğrulanamadı; LIVE ilan edilmedi."
        );
      }

      this.state.transport = transport;
      this.state.mediaVerified = true;
      this.state.status = "live";
      this.state.startedAt = new Date().toISOString();
      this.emit("live", this.getSnapshot());
      this.emit("status", this.getSnapshot());
      return this.getSnapshot();
    } catch (err) {
      await this._rollbackPartialStart(prepared);
      this.state.status = "error";
      this.state.error = err.message || String(err);
      this.emit("error", err);
      this.emit("status", this.getSnapshot());
      throw err;
    } finally {
      this._lock = false;
    }
  }

  _attachFfmpegWatchdog() {
    this._detachFfmpegWatchdog();
    this._ffmpegExitHandler = async ({ code }) => {
      if (this.state.status !== "live" && this.state.status !== "starting") return;
      this.state.error = `FFmpeg beklenmedik şekilde kapandı (kod=${code}). Yayın temizleniyor.`;
      try {
        await this.stop({ reason: "ffmpeg-exit" });
      } catch {
        /* ignore */
      }
    };
    this.streamer.on("exit", this._ffmpegExitHandler);
  }

  _detachFfmpegWatchdog() {
    if (this._ffmpegExitHandler) {
      this.streamer.off("exit", this._ffmpegExitHandler);
      this._ffmpegExitHandler = null;
    }
  }

  async _rollbackPartialStart(prepared) {
    const errors = [];
    this._detachFfmpegWatchdog();
    try {
      await this.streamer.stop();
    } catch (err) {
      errors.push(`FFmpeg: ${err.message}`);
    }
    try {
      if (this.state.ownedObsStream) {
        await this.obsStop(this.cfg, {
          ownedStream: true,
          previousScene: this.state.previousObsScene,
        });
      }
    } catch (err) {
      errors.push(`OBS: ${err.message}`);
    }
    const call = this.state.call || prepared?.call;
    if (call && this._client) {
      try {
        await this.discardFn(this._client, call);
      } catch (err) {
        errors.push(`MTProto discard: ${err.message}`);
      }
    }
    this.state.call = null;
    this.state.rtmp = null;
    this.state.viewingLink = null;
    this.state.transport = null;
    this.state.ownedObsStream = false;
    this.state.previousObsScene = null;
    this.state.mediaVerified = false;
    this.state.startedAt = null;
    if (errors.length) this.state.error = errors.join("; ");
  }

  async stop({ reason } = {}) {
    if (this._lock && this.state.status === "starting") {
      // allow stop during failed start via rollback; concurrent stop while starting waits
    }
    if (this.state.status === "idle") {
      return this.getSnapshot();
    }
    if (this._lock && this.state.status === "stopping") {
      return this.getSnapshot();
    }

    this._lock = true;
    this.state.status = "stopping";
    this.emit("status", this.getSnapshot());

    const errors = [];
    this._detachFfmpegWatchdog();
    try {
      if (this.state.engine === "ffmpeg" || this.streamer.running) {
        await this.streamer.stop();
      }
    } catch (err) {
      errors.push(`FFmpeg: ${err.message}`);
    }

    try {
      if (this.state.engine === "obs") {
        await this.obsStop(this.cfg, {
          ownedStream: this.state.ownedObsStream,
          previousScene: this.state.previousObsScene,
        });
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
    this.state.ownedObsStream = false;
    this.state.previousObsScene = null;
    this.state.mediaVerified = false;
    this.state.startedAt = null;
    this.state.error = errors.length
      ? errors.join("; ")
      : reason
        ? `Durduruldu: ${reason}`
        : null;
    this.emit("stopped", this.getSnapshot());
    this.emit("status", this.getSnapshot());
    this._lock = false;
    return this.getSnapshot();
  }
}

/**
 * Default LIVE verification: encoder must remain healthy / OBS output active.
 * Does not claim Telegram CDN viewer playback without further Windows evidence.
 */
export async function defaultVerifyLive({ engine, streamer, transport }) {
  if (engine === "ffmpeg") {
    if (!streamer.running) {
      return { ok: false, error: "FFmpeg süreci ayakta değil." };
    }
    return { ok: true, method: "ffmpeg-process-alive" };
  }
  if (!transport?.status?.active && !transport?.ownedStream) {
    return { ok: false, error: "OBS çıktısı aktif değil." };
  }
  if (transport?.status && transport.status.active !== true) {
    return { ok: false, error: "OBS stream status active değil." };
  }
  return { ok: true, method: "obs-output-active" };
}
