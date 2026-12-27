import test from "node:test";
import assert from "node:assert/strict";
import { parseParamsBillions, estimateModelMemory, memoryVerdict, suggestContext, parseNvidiaSmi, kvBytesPerToken, formatGb } from "../src/lib/memoryEstimate.ts";

const GB = 1024 * 1024 * 1024;
const RTX4080S = { name: "NVIDIA GeForce RTX 4080 SUPER", totalMb: 16376, freeMb: 15200 };

test("parseParamsBillions reads sizes from common GGUF names", () => {
  assert.equal(parseParamsBillions("Qwen2.5-14B-Instruct-Q4_K_M.gguf"), 14);
  assert.equal(parseParamsBillions("qwen2.5-0.5b-instruct-q4_k_m.gguf"), 0.5);
  assert.equal(parseParamsBillions("Llama-3.1-8B-Instruct.Q5_K_M.gguf"), 8);
  assert.equal(parseParamsBillions("model-q4_k_m.gguf"), null);
});

test("Qwen2.5 14B Q4_K_M on a 16 GB card: fits at 8192, still fits at 16384", () => {
  const bytes = 8.99 * GB;
  const e8 = estimateModelMemory(bytes, 8192, "Qwen2.5-14B-Instruct-Q4_K_M.gguf");
  assert.ok(e8.totalMb > 9500 && e8.totalMb < 12000, `total ${e8.totalMb}`);
  assert.equal(memoryVerdict(e8, RTX4080S), "fits");
  const e16 = estimateModelMemory(bytes, 16384, "Qwen2.5-14B-Instruct-Q4_K_M.gguf");
  assert.ok(e16.totalMb > e8.totalMb + 1400);
  assert.equal(suggestContext(bytes, RTX4080S, "Qwen2.5-14B-Instruct-Q4_K_M.gguf"), 16384);
});

test("a 32B Q4 model does not fit a 16 GB card; the suggestion is null", () => {
  const bytes = 19.9 * GB;
  assert.equal(memoryVerdict(estimateModelMemory(bytes, 4096, "Qwen2.5-32B-Instruct-Q4_K_M.gguf"), RTX4080S), "too-big");
  assert.equal(suggestContext(bytes, RTX4080S, "Qwen2.5-32B-Instruct-Q4_K_M.gguf"), null);
});

test("when the card is busy (little free memory) the verdict and suggestion shrink", () => {
  const busy = { ...RTX4080S, freeMb: 9000 };
  const bytes = 4.7 * GB; // 7B Q4
  assert.equal(memoryVerdict(estimateModelMemory(bytes, 8192, "Qwen2.5-7B-Instruct-Q4_K_M.gguf"), busy), "fits");
  const lowFree = { ...RTX4080S, freeMb: 7000 };
  assert.equal(memoryVerdict(estimateModelMemory(bytes, 16384, "Qwen2.5-7B-Instruct-Q4_K_M.gguf"), lowFree), "too-big");
  assert.equal(suggestContext(bytes, lowFree, "Qwen2.5-7B-Instruct-Q4_K_M.gguf"), 4096);
  const veryLow = { ...RTX4080S, freeMb: 3000 };
  assert.equal(suggestContext(bytes, veryLow, "Qwen2.5-7B-Instruct-Q4_K_M.gguf"), null);
});

test("no GPU info -> unknown, never a false alarm", () => {
  assert.equal(memoryVerdict(estimateModelMemory(5 * GB, 8192), null), "unknown");
  assert.equal(suggestContext(5 * GB, null), null);
});

test("kv cost grows with model size class; bigger context costs more", () => {
  assert.ok(kvBytesPerToken(0.4 * GB, "q-0.5b.gguf") < kvBytesPerToken(9 * GB, "x-14b.gguf"));
  assert.ok(estimateModelMemory(5 * GB, 16384).kvMb > estimateModelMemory(5 * GB, 4096).kvMb);
  assert.equal(formatGb(10240), "10.0 GB");
});

test("parseNvidiaSmi: single, multiple and junk lines", () => {
  assert.deepEqual(parseNvidiaSmi("NVIDIA GeForce RTX 4080 SUPER, 16376, 15200\n"), [RTX4080S]);
  const two = parseNvidiaSmi("NVIDIA A, 8192, 100\r\nNVIDIA B, 24576, 20000\r\n");
  assert.equal(two.length, 2);
  assert.deepEqual(parseNvidiaSmi("NVIDIA-SMI has failed because it couldn't communicate\n"), []);
  assert.deepEqual(parseNvidiaSmi(""), []);
});
