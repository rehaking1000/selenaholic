import { spawn } from "node:child_process";
import { EventEmitter } from "node:events";

export const CANVAS = { width: 1920, height: 1080 };

/**
 * Build FFmpeg argv for pushing A/V to a Telegram RTMP publish URL.
 * Windows capture requires a real audio device — silent anullsrc is forbidden.
 */
export function buildFfmpegArgs(cfg, publishUrl, { allowSynthetic = false } = {}) {
  const ff = cfg.ffmpeg || {};
  const mode = cfg.broadcast.captureMode || "monitor";
  const fps = ff.fps || 30;
  const size = ff.size || `${CANVAS.width}x${CANVAS.height}`;
  const vBitrate = ff.videoBitrate || "4500k";
  const aBitrate = ff.audioBitrate || "160k";
  const preset = ff.preset || "veryfast";
  const [outW, outH] = String(size)
    .split("x")
    .map((n) => Number(n) || 0);
  const width = outW || CANVAS.width;
  const height = outH || CANVAS.height;
  const scaleFilter = `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,setsar=1`;

  const args = ["-hide_banner", "-loglevel", "warning", "-y"];

  if (mode === "url") {
    const inputUrl = cfg.broadcast.directInputUrl;
    if (!inputUrl) {
      throw new Error("CAPTURE_MODE=url için DIRECT_INPUT_URL gerekli.");
    }
    args.push("-re", "-i", inputUrl);
  } else if (process.platform === "win32") {
    if (mode === "window") {
      if (!cfg.broadcast.windowTitle) {
        throw new Error("Pencere yakalama için WINDOW_TITLE gerekli.");
      }
      args.push(
        "-f",
        "gdigrab",
        "-framerate",
        String(fps),
        "-i",
        `title=${cfg.broadcast.windowTitle}`
      );
    } else {
      args.push("-f", "gdigrab", "-framerate", String(fps), "-i", "desktop");
    }
    const audioDevice = String(cfg.broadcast.audioDevice || "").trim();
    if (!audioDevice) {
      throw new Error(
        "FFmpeg ekran/pencere yakalama için AUDIO_DEVICE zorunlu (sessiz anullsrc yasak)."
      );
    }
    args.push("-f", "dshow", "-i", `audio=${audioDevice}`);
  } else if (allowSynthetic || process.env.SELENA_ALLOW_SYNTHETIC_FFMPEG === "1") {
    // Cloud/unit only — never used as a claim of Windows capture verification
    args.push(
      "-f",
      "lavfi",
      "-i",
      `testsrc=size=${width}x${height}:rate=${fps}`,
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=1000:sample_rate=44100"
    );
  } else {
    throw new Error(
      "Bu platformda gdigrab yok. Windows'ta çalıştırın veya CAPTURE_MODE=url kullanın."
    );
  }

  args.push(
    "-filter:v",
    scaleFilter,
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-preset",
    preset,
    "-b:v",
    vBitrate,
    "-maxrate",
    vBitrate,
    "-bufsize",
    "8000k",
    "-g",
    String(fps * 2),
    "-c:a",
    "aac",
    "-b:a",
    aBitrate,
    "-ar",
    "44100",
    "-f",
    "flv",
    publishUrl
  );

  return args;
}

export class FfmpegStreamer extends EventEmitter {
  constructor() {
    super();
    this.proc = null;
    this.startedAt = null;
    this.lastError = null;
    this._exitCode = null;
    this._startGeneration = 0;
  }

  get running() {
    return Boolean(this.proc && this.proc.exitCode === null && !this.proc.killed);
  }

  start(cfg, publishUrl, opts = {}) {
    if (this.running) throw new Error("FFmpeg zaten çalışıyor (eşzamanlı yayın yok).");
    const binary = cfg.ffmpeg?.binary || "ffmpeg";
    const args = buildFfmpegArgs(cfg, publishUrl, opts);
    this.lastError = null;
    this._exitCode = null;
    this.startedAt = new Date();
    const generation = ++this._startGeneration;
    this.proc = spawn(binary, args, { stdio: ["ignore", "pipe", "pipe"] });

    const onChunk = (buf) => {
      const text = buf.toString();
      this.emit("log", text);
      if (/error|failed|invalid|not found|cannot/i.test(text)) {
        this.lastError = text.trim().slice(-500);
      }
    };
    this.proc.stdout.on("data", onChunk);
    this.proc.stderr.on("data", onChunk);
    this.proc.on("exit", (code, signal) => {
      if (generation !== this._startGeneration) return;
      this._exitCode = code;
      if (code && code !== 0) {
        this.lastError =
          this.lastError || `FFmpeg çıkış kodu ${code}${signal ? `/${signal}` : ""}`;
      }
      this.emit("exit", { code, signal, generation });
      this.proc = null;
    });
    this.proc.on("error", (err) => {
      if (generation !== this._startGeneration) return;
      this.lastError = err.message;
      this.emit("error", err);
      this.proc = null;
    });

    return {
      ok: true,
      pid: this.proc.pid,
      args: redactArgs(args),
      engine: "ffmpeg",
      generation,
    };
  }

  /**
   * Wait until process is still alive after a settle period, or fail.
   */
  async waitUntilHealthy({ timeoutMs = 8000, settleMs = 1500 } = {}) {
    const started = Date.now();
    await sleep(settleMs);
    while (Date.now() - started < timeoutMs) {
      if (!this.running) {
        throw new Error(
          this.lastError ||
            `FFmpeg erken sonlandı (kod=${this._exitCode ?? "bilinmiyor"}).`
        );
      }
      await sleep(250);
    }
    if (!this.running) {
      throw new Error(this.lastError || "FFmpeg sağlıklı değil.");
    }
    return { ok: true, pid: this.proc?.pid };
  }

  async stop() {
    if (!this.proc) return { ok: true, alreadyStopped: true };
    const proc = this.proc;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        try {
          proc.kill("SIGKILL");
        } catch {
          /* ignore */
        }
      }, 4000);
      proc.once("exit", (code) => {
        clearTimeout(timer);
        resolve({ ok: true, code, alreadyStopped: false });
      });
      try {
        proc.kill("SIGTERM");
      } catch {
        clearTimeout(timer);
        resolve({ ok: true, alreadyStopped: false });
      }
    });
  }

  status() {
    return {
      running: this.running,
      pid: this.proc?.pid || null,
      startedAt: this.startedAt,
      lastError: this.lastError,
      exitCode: this._exitCode,
    };
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function redactArgs(args) {
  return args.map((a) => {
    if (typeof a === "string" && /rtmps?:\/\//i.test(a)) {
      return a.replace(/\/s\/[^/]+/i, "/s/***");
    }
    return a;
  });
}

export const defaultStreamer = new FfmpegStreamer();
