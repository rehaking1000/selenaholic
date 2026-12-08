import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  PUBLIC_FALLBACK_VIEWING_LINK,
  buildChannelFallbackLink,
} from "../../src/mtproto/client.js";

describe("public fallback viewing link", () => {
  it("is SelenaCanliTV livestream URL", () => {
    assert.equal(
      PUBLIC_FALLBACK_VIEWING_LINK,
      "https://t.me/SelenaCanliTV?livestream"
    );
  });

  it("buildChannelFallbackLink returns canonical URL", async () => {
    const link = await buildChannelFallbackLink({}, "@anything");
    assert.equal(link, PUBLIC_FALLBACK_VIEWING_LINK);
  });
});
