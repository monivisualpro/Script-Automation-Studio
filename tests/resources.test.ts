import test from "node:test";
import assert from "node:assert/strict";
import { parseNvidiaSmi, readResources } from "../server/resources.ts";

test("GPU line is parsed; missing tool gives no GPU; numbers are sane", async () => {
  const g = parseNvidiaSmi("NVIDIA GeForce RTX 4080 SUPER, 8500, 16376, 0, 40\n")!;
  assert.deepEqual([g.name, g.total, g.temp], ["NVIDIA GeForce RTX 4080 SUPER", 16376 * 1024 * 1024, 40]);
  assert.equal(parseNvidiaSmi("not found"), null);
  const r = await readResources();
  assert.ok(r.ram.used <= r.ram.total && r.cpu.percent >= 0 && r.cpu.percent <= 100);
});
