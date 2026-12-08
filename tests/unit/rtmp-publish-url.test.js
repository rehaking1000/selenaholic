import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildPublishUrl } from "../../src/mtproto/client.js";

describe("buildPublishUrl", () => {
  it("appends key to telegram rtmp base", () => {
    const url = buildPublishUrl("rtmps://dc4-1.rtmp.t.me/s/", "SECRETKEY123");
    assert.equal(url, "rtmps://dc4-1.rtmp.t.me/s/SECRETKEY123");
  });

  it("normalizes missing slash", () => {
    const url = buildPublishUrl("rtmps://dc4-1.rtmp.t.me/s", "ABC");
    assert.equal(url, "rtmps://dc4-1.rtmp.t.me/s/ABC");
  });
});
