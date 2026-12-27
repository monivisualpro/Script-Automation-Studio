import test from "node:test";
import assert from "node:assert/strict";
import { startupTimeoutMs, lowMemoryFallback, QWEN_MODEL_CATALOG } from "../server/localEngine.ts";

const GB = 1024 * 1024 * 1024;

test("startup timeout grows with the model size (a 14B Q4 model is not killed after 90 s)", () => {
  assert.ok(startupTimeoutMs(2 * GB) >= 4 * 60_000);
  assert.ok(startupTimeoutMs(9 * GB) > 90_000 * 3);
  assert.ok(startupTimeoutMs(9 * GB) > startupTimeoutMs(2 * GB));
  assert.equal(startupTimeoutMs(500 * GB), 15 * 60_000, "capped at 15 minutes");
  assert.equal(startupTimeoutMs(0), 4 * 60_000);
});

test("low-memory fallback shrinks the context first, then the GPU layers", () => {
  const first = lowMemoryFallback(0, { gpuLayers: 99, ctxSize: 16384 }, 48)!;
  assert.deepEqual(first, { gpuLayers: 99, ctxSize: 4096 });
  const second = lowMemoryFallback(1, { gpuLayers: 99, ctxSize: 4096 }, 48)!;
  assert.equal(second.ctxSize, 4096);
  assert.equal(second.gpuLayers, Math.floor(48 * 0.65));
  assert.equal(lowMemoryFallback(2, { gpuLayers: 20, ctxSize: 4096 }, 48), null, "gives up after two retries");
  // unknown layer count falls back to a sane guess
  assert.ok(lowMemoryFallback(1, { gpuLayers: 999, ctxSize: 8192 }, null)!.gpuLayers > 0);
});

test("catalog includes a 14B Qwen entry for 16 GB cards", () => {
  const m = QWEN_MODEL_CATALOG.find((x) => /14b/i.test(x.id));
  assert.ok(m);
  assert.match(m!.fileName, /\.gguf$/);
});
