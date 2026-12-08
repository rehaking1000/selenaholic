import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

describe("Windows bat packaging", () => {
  for (const name of ["setup.bat", "start.bat", "diagnose.bat"]) {
    it(`${name} exists and calls node`, () => {
      const text = fs.readFileSync(path.join(root, name), "utf8");
      assert.match(text, /@echo off/i);
      if (name === "setup.bat") {
        assert.match(text, /npm install/i);
      } else {
        assert.match(text, /node /i);
      }
    });
  }

  it("Turkish guide exists", () => {
    const text = fs.readFileSync(path.join(root, "KURULUM.md"), "utf8");
    assert.match(text, /setup\.bat/);
    assert.match(text, /OBS/);
    assert.match(text, /Telegram/);
  });

  it("Windows test checklist exists", () => {
    const text = fs.readFileSync(path.join(root, "WINDOWS-TESTLERI.md"), "utf8");
    assert.match(text, /diagnose\.bat/);
    assert.match(text, /kanıt/i);
  });
});
