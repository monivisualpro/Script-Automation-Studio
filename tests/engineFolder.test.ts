import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  setCustomEngineDirectory,
  getEngineRootDir,
  getEngineBinDir,
  getDefaultModelsDir,
  getLocalEngineStatus,
  LOCAL_ENGINE_ROOT,
  LOCAL_ENGINE_CONFIG_PATH,
} from "../server/localEngine.ts";

test("engine folder: choose, use bin/models inside it, reset", () => {
  const hadConfig = fs.existsSync(LOCAL_ENGINE_CONFIG_PATH);
  const backup = hadConfig ? fs.readFileSync(LOCAL_ENGINE_CONFIG_PATH, "utf8") : null;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sas-engine-"));
  try {
    const status = setCustomEngineDirectory(dir);
    assert.equal(getEngineRootDir(), dir);
    assert.equal(status.customEngineDir, dir);
    assert.equal(getEngineBinDir(), path.join(dir, "bin"));
    assert.equal(getDefaultModelsDir(), path.join(dir, "models"));
    assert.ok(fs.statSync(path.join(dir, "bin")).isDirectory(), "bin/ created");
    assert.ok(fs.statSync(path.join(dir, "models")).isDirectory(), "models/ created");

    // a model dropped into models/ is detected
    fs.writeFileSync(path.join(dir, "models", "test-model.gguf"), "x");
    assert.ok(getLocalEngineStatus().models.some((m) => m.fileName === "test-model.gguf"));

    const reset = setCustomEngineDirectory("");
    assert.equal(reset.customEngineDir, null);
    assert.equal(getEngineRootDir(), LOCAL_ENGINE_ROOT);
  } finally {
    if (backup !== null) fs.writeFileSync(LOCAL_ENGINE_CONFIG_PATH, backup);
    else if (fs.existsSync(LOCAL_ENGINE_CONFIG_PATH)) fs.unlinkSync(LOCAL_ENGINE_CONFIG_PATH);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("engine folder: missing folder and file paths are rejected with a clear message", () => {
  assert.throws(() => setCustomEngineDirectory(path.join(os.tmpdir(), "sas-does-not-exist-xyz")), /does not exist/);
  const f = path.join(os.tmpdir(), `sas-file-${Date.now()}.txt`);
  fs.writeFileSync(f, "x");
  try {
    assert.throws(() => setCustomEngineDirectory(f), /is a file/);
  } finally {
    fs.unlinkSync(f);
  }
});
