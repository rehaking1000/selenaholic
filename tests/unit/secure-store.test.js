import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

describe("secure-store", () => {
  let tmp;
  let mod;
  const secret = "test-secret-key-32chars-minimum!";

  before(async () => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "selena-sec-"));
    process.env.SELENA_TEST_ROOT = tmp;
    // Patch ROOT by importing after writing a shim — call functions with paths via rewriting
    // Instead: dynamically import and monkey by writing store into tmp through chdir
    fs.mkdirSync(path.join(tmp, "data"), { recursive: true });
    const prev = process.cwd();
    process.chdir(tmp);
    // Copy module dependencies minimally by setting ROOT via env isn't supported —
    // import real module and use save with absolute by temporarily linking
    mod = await import("../../src/secure-store.js");
    // The module uses ROOT from paths.js (workspace). We'll test crypto via writing to workspace data then cleanup.
    process.chdir(prev);
  });

  after(() => {
    const enc = path.join(process.cwd(), "data", "credentials.enc");
    if (fs.existsSync(enc)) fs.unlinkSync(enc);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it("round-trips credentials", () => {
    mod.saveSecureCredentials(secret, {
      apiId: 12345,
      apiHash: "abcd",
      session: "SESSIONDATA",
      peer: "@selena",
    });
    const loaded = mod.loadSecureCredentials(secret);
    assert.equal(loaded.apiId, 12345);
    assert.equal(loaded.session, "SESSIONDATA");
    assert.equal(mod.secureStoreExists(), true);
    const pub = mod.publicCredentialStatus(loaded);
    assert.equal(pub.hasSession, true);
    assert.equal(pub.hasApiHash, true);
  });

  it("rejects short secret", () => {
    assert.throws(() => mod.saveSecureCredentials("short", { a: 1 }));
  });
});
