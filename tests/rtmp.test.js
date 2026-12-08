import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  validateRtmpServer,
  validateStreamKey,
  buildObsStreamSettings,
  redactStreamKey,
} from "../src/rtmp.js";

describe("validateRtmpServer", () => {
  it("accepts typical Telegram RTMPS URL", () => {
    const r = validateRtmpServer("rtmps://dc4-1.rtmp.t.me/s/");
    assert.equal(r.ok, true);
    assert.match(r.normalized, /\/$/);
  });

  it("accepts rtmp without trailing slash", () => {
    const r = validateRtmpServer("rtmp://dc4-1.rtmp.t.me/s");
    assert.equal(r.ok, true);
  });

  it("rejects empty", () => {
    assert.equal(validateRtmpServer("").ok, false);
  });

  it("rejects non-rtmp scheme", () => {
    assert.equal(validateRtmpServer("https://t.me/s/").ok, false);
  });

  it("rejects non-telegram host", () => {
    assert.equal(validateRtmpServer("rtmps://live.example.com/app/").ok, false);
  });
});

describe("validateStreamKey", () => {
  it("accepts long opaque key", () => {
    assert.equal(validateStreamKey("abcdEFGH1234567890").ok, true);
  });

  it("rejects placeholder", () => {
    assert.equal(validateStreamKey("changeme").ok, false);
  });

  it("rejects short key", () => {
    assert.equal(validateStreamKey("abc").ok, false);
  });
});

describe("buildObsStreamSettings", () => {
  it("builds settings object", () => {
    const r = buildObsStreamSettings(
      "rtmps://dc4-1.rtmp.t.me/s/",
      "secretkey123456"
    );
    assert.equal(r.ok, true);
    assert.equal(r.settings.server.endsWith("/"), true);
    assert.equal(r.settings.key, "secretkey123456");
  });
});

describe("redactStreamKey", () => {
  it("hides middle", () => {
    const r = redactStreamKey("abcdefghijklmnop");
    assert.equal(r.startsWith("ab"), true);
    assert.equal(r.includes("*"), true);
    assert.equal(r.endsWith("mnop"), true);
  });
});
