import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadConfig, validateConfig, maskSecret } from "../src/config.js";

function makeTempProject() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "selena-cfg-"));
  fs.mkdirSync(path.join(dir, "config"));
  fs.writeFileSync(
    path.join(dir, "config", "default.json"),
    JSON.stringify({
      obs: { host: "127.0.0.1", port: 4455, password: "", connectTimeoutMs: 1000 },
      telegram: {
        rtmpServer: "",
        streamKey: "",
        botToken: "",
        chatId: "",
        notifyOnStart: true,
      },
      behavior: { autoStartObsStream: false, pollIntervalMs: 1000, maxPollSeconds: 10 },
    })
  );
  return dir;
}

describe("loadConfig / validateConfig", () => {
  let dir;
  const prev = {};

  before(() => {
    dir = makeTempProject();
    for (const key of [
      "OBS_HOST",
      "OBS_PORT",
      "OBS_PASSWORD",
      "TELEGRAM_RTMP_SERVER",
      "TELEGRAM_STREAM_KEY",
      "TELEGRAM_BOT_TOKEN",
      "TELEGRAM_CHAT_ID",
      "AUTO_START_OBS_STREAM",
    ]) {
      prev[key] = process.env[key];
      delete process.env[key];
    }
  });

  after(() => {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("loads defaults", () => {
    const cfg = loadConfig({ root: dir });
    assert.equal(cfg.obs.port, 4455);
    assert.equal(cfg.behavior.autoStartObsStream, false);
  });

  it("applies .env overrides", () => {
    fs.writeFileSync(
      path.join(dir, ".env"),
      [
        "OBS_PORT=4555",
        "OBS_PASSWORD=secret",
        "TELEGRAM_RTMP_SERVER=rtmps://dc4-1.rtmp.t.me/s/",
        "TELEGRAM_STREAM_KEY=realsecretkey99",
        "AUTO_START_OBS_STREAM=true",
      ].join("\n")
    );
    // Clear so file can set them
    delete process.env.OBS_PORT;
    delete process.env.OBS_PASSWORD;
    delete process.env.TELEGRAM_RTMP_SERVER;
    delete process.env.TELEGRAM_STREAM_KEY;
    delete process.env.AUTO_START_OBS_STREAM;

    const cfg = loadConfig({ root: dir });
    assert.equal(cfg.obs.port, 4555);
    assert.equal(cfg.obs.password, "secret");
    assert.equal(cfg.behavior.autoStartObsStream, true);
    const v = validateConfig(cfg);
    assert.equal(v.ok, true);
  });

  it("flags bad bot token when required", () => {
    const cfg = loadConfig({ root: dir });
    cfg.telegram.botToken = "not-a-token";
    cfg.telegram.chatId = "1";
    const v = validateConfig(cfg, { requireBot: true });
    assert.equal(v.ok, false);
    assert.ok(v.errors.some((e) => /BOT_TOKEN/i.test(e)));
  });
});

describe("maskSecret", () => {
  it("masks", () => {
    assert.equal(maskSecret(""), "(boş)");
    assert.match(maskSecret("abcdefgh"), /\*+efgh/);
  });
});
