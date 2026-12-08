import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

describe("Windows packaging", () => {
  for (const name of ["setup.bat", "start.bat", "stop.bat", "diagnose.bat", "panel.bat"]) {
    it(`${name} exists`, () => {
      assert.ok(fs.existsSync(path.join(root, name)));
    });
  }

  it("Turkish docs mention approval and fail-closed", () => {
    const text = fs.readFileSync(path.join(root, "KURULUM.md"), "utf8");
    assert.match(text, /fail-closed/i);
    assert.match(text, /önizleme/i);
    assert.match(text, /stop\.bat/);
    assert.match(text, /SelenaCanliTV\?livestream/);
  });
});
