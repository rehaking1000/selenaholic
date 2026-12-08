import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  botApiUrl,
  buildGoLiveMessage,
  looksLikeBotToken,
  getMe,
  sendMessage,
} from "../src/telegram.js";

describe("telegram helpers", () => {
  it("builds api url", () => {
    assert.equal(
      botApiUrl("123:ABC", "getMe"),
      "https://api.telegram.org/bot123:ABC/getMe"
    );
  });

  it("validates token shape", () => {
    assert.equal(looksLikeBotToken("123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw"), true);
    assert.equal(looksLikeBotToken("bad"), false);
  });

  it("builds go-live message", () => {
    const msg = buildGoLiveMessage({
      channelHint: "Test",
      when: new Date("2026-01-01T12:00:00.000Z"),
    });
    assert.match(msg, /Selena/);
    assert.match(msg, /Test/);
    assert.match(msg, /2026-01-01/);
  });

  it("getMe uses fetchImpl", async () => {
    const fetchImpl = async () => ({
      ok: true,
      status: 200,
      json: async () => ({ ok: true, result: { username: "selena_bot" } }),
    });
    const r = await getMe("123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw", {
      fetchImpl,
    });
    assert.equal(r.ok, true);
    assert.equal(r.bot.username, "selena_bot");
  });

  it("sendMessage posts body", async () => {
    let body;
    const fetchImpl = async (_url, init) => {
      body = JSON.parse(init.body);
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true, result: { message_id: 42 } }),
      };
    };
    const r = await sendMessage("123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw", "-1001", "merhaba", {
      fetchImpl,
    });
    assert.equal(r.ok, true);
    assert.equal(r.messageId, 42);
    assert.equal(body.text, "merhaba");
    assert.equal(body.chat_id, "-1001");
  });
});
