import { spawn } from "node:child_process";
import { EventEmitter } from "node:events";

/**
 * Build FFmpeg argv for pushing A/V to a Telegram RTMP publish URL.
 * Windows capture uses gdigrab / dshow; URL mode uses any ffmpeg input.
 */
export function buildFfmpegArgs(cfg, publishUrl) {
  const ff = cfg.ffmpeg || {};
  const mode = cfg.broadcast.captureMode || "monitor";
  const fps = ff.fps || 30;
  const size = ff.size || "1280x720";
  const vBitrate = ff.videoBitrate || "2500k";
  const aBitrate = ff.audioBitrate || "160k";
  const preset = ff.preset || "veryfast";

  const args = ["-hide_banner", "-loglevel", "warning", "-y"];

  if (mode === "url") {
    const inputUrl = cfg.broadcast.directInputUrl;
    if (!inputUrl) {
      throw new Error("CAPTURE_MODE=url için DIRECT_INPUT_URL gerekli.");
    }
    args.push("-re", "-i", inputUrl);
  } else if (process.platform === "win32") {
    if (mode === "window" && cfg.broadcast.windowTitle) {
      args.push(
        "-f",
        "gdigrab",
        "-framerate",
        String(fps),
        "-i",
        `title=${cfg.broadcast.windowTitle}`
      );
    } else {
      // Full desktop (primary). monitor index mapping is limited in gdigrab;
      // offset can be used for multi-monitor setups by advanced users.
      args.push("-f", "gdigrab", "-framerate", String(fps), "-i", "desktop");
    }
    if (cfg.broadcast.audioDevice) {
      args.push("-f", "dshow", "-i", `audio=${cfg.broadcast.audioDevice}`);
    } else {
      // Silent audio track so Telegram RTMP always receives AAC
      args.push("-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=44100");
    }
  } else {
    // Linux/cloud: synthetic test pattern — proves encoder path; not a claim of Windows capture
    args.push(
      "-f",
      "lavfi",
      "-i",
      `testsrc=size=${size}:rate=${fps}`,
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=1000:sample_rate=44100"
    );
  }

  args.push(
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
    "5000k",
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
  }

  get running() {
    return Boolean(this.proc && this.proc.exitCode === null);
  }

  start(cfg, publishUrl) {
    if (this.running) throw new Error("FFmpeg zaten çalışıyor.");
    const binary = cfg.ffmpeg?.binary || "ffmpeg";
    const args = buildFfmpegArgs(cfg, publishUrl);
    this.lastError = null;
    this.startedAt = new Date();
    this.proc = spawn(binary, args, { stdio: ["ignore", "pipe", "pipe"] });

    const onChunk = (buf) => {
      const text = buf.toString();
      this.emit("log", text);
      if (/error|failed|invalid/i.test(text)) this.lastError = text.trim();
    };
    this.proc.stdout.on("data", onChunk);
    this.proc.stderr.on("data", onChunk);
    this.proc.on("exit", (code, signal) => {
      this.emit("exit", { code, signal });
      this.proc = null;
    });
    this.proc.on("error", (err) => {
      this.lastError = err.message;
      this.emit("error", err);
      this.proc = null;
    });

    return {
      ok: true,
      pid: this.proc.pid,
      args: redactArgs(args),
      engine: "ffmpeg",
    };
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
    };
  }
}

function redactArgs(args) {
  return args.map((a, i) => {
    if (typeof a === "string" && /rtmps?:\/\//i.test(a)) {
      return a.replace(/\/s\/[^/]+/i, "/s/***");
    }
    // previous token was -i and value looks like key-only? keep
    if (i > 0 && args[i - 1] === "-i" && /rtmps?:\/\//i.test(String(a))) {
      return String(a).replace(/\/s\/[^/]+/i, "/s/***");
    }
    return a;
  });
}

export const defaultStreamer = new FfmpegStreamer();
