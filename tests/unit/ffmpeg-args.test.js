import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildFfmpegArgs } from "../../src/ffmpeg/streamer.js";

describe("buildFfmpegArgs", () => {
  it("builds url mode with flv output", () => {
    const args = buildFfmpegArgs(
      {
        broadcast: { captureMode: "url", directInputUrl: "https://example.com/in.mp4" },
        ffmpeg: { fps: 30, size: "1280x720", videoBitrate: "2500k", audioBitrate: "160k", preset: "veryfast" },
      },
      "rtmps://dc4-1.rtmp.t.me/s/KEY"
    );
    assert.ok(args.includes("-re"));
    assert.ok(args.includes("https://example.com/in.mp4"));
    assert.ok(args.includes("libx264"));
    assert.ok(args.includes("aac"));
    assert.ok(args.includes("-f"));
    assert.ok(args.includes("flv"));
    assert.equal(args.at(-1), "rtmps://dc4-1.rtmp.t.me/s/KEY");
  });

  it("linux uses lavfi test sources for monitor mode", () => {
    if (process.platform === "win32") return;
    const args = buildFfmpegArgs(
      {
        broadcast: { captureMode: "monitor" },
        ffmpeg: {},
      },
      "rtmps://dc4-1.rtmp.t.me/s/KEY"
    );
    assert.ok(args.some((a) => String(a).includes("testsrc")));
    assert.ok(args.includes("libx264"));
  });

  it("url mode requires DIRECT_INPUT_URL", () => {
    assert.throws(() =>
      buildFfmpegArgs(
        { broadcast: { captureMode: "url", directInputUrl: "" }, ffmpeg: {} },
        "rtmps://x/s/k"
      )
    );
  });
});
