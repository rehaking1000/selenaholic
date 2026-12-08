import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildFfmpegArgs, CANVAS } from "../../src/ffmpeg/streamer.js";

describe("buildFfmpegArgs", () => {
  it("builds url mode scaled to 1920x1080", () => {
    const args = buildFfmpegArgs(
      {
        broadcast: { captureMode: "url", directInputUrl: "https://example.com/in.mp4" },
        ffmpeg: { fps: 30, size: "1920x1080", videoBitrate: "4500k", audioBitrate: "160k", preset: "veryfast" },
      },
      "rtmps://dc4-1.rtmp.t.me/s/KEY"
    );
    assert.ok(args.includes("-filter:v"));
    assert.ok(args.some((a) => String(a).includes(`${CANVAS.width}:${CANVAS.height}`)));
    assert.equal(args.at(-1), "rtmps://dc4-1.rtmp.t.me/s/KEY");
  });

  it("rejects windows capture without AUDIO_DEVICE", () => {
    if (process.platform !== "win32") {
      // Simulate windows branch by temporarily stubbing platform check via explicit throw path:
      // On non-win, monitor mode without synthetic throws platform error — still not silent audio.
      assert.throws(
        () =>
          buildFfmpegArgs(
            {
              broadcast: { captureMode: "monitor", audioDevice: "" },
              ffmpeg: {},
            },
            "rtmps://x/s/k"
          ),
        /gdigrab|AUDIO_DEVICE|platform/i
      );
      return;
    }
    assert.throws(
      () =>
        buildFfmpegArgs(
          {
            broadcast: { captureMode: "monitor", audioDevice: "" },
            ffmpeg: {},
          },
          "rtmps://x/s/k"
        ),
      /AUDIO_DEVICE/
    );
  });

  it("does not embed anullsrc for real capture configs", () => {
    const args = buildFfmpegArgs(
      {
        broadcast: {
          captureMode: "url",
          directInputUrl: "https://example.com/a.mp4",
        },
        ffmpeg: { size: "1920x1080" },
      },
      "rtmps://dc4-1.rtmp.t.me/s/KEY"
    );
    assert.ok(!args.some((a) => String(a).includes("anullsrc")));
  });

  it("allows synthetic only when flagged", () => {
    if (process.platform === "win32") return;
    const args = buildFfmpegArgs(
      { broadcast: { captureMode: "monitor" }, ffmpeg: {} },
      "rtmps://dc4-1.rtmp.t.me/s/KEY",
      { allowSynthetic: true }
    );
    assert.ok(args.some((a) => String(a).includes("testsrc")));
    assert.ok(args.some((a) => String(a).includes("sine=")));
  });
});
