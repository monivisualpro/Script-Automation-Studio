import test from "node:test";
import assert from "node:assert/strict";
import { exportHistory, importHistory } from "../src/lib/historyBackup.ts";

test("History restore adds only missing items and never past the limit", async () => {
  const saved: string[] = [];
  const fake = (async (url: string, init?: any) => {
    const body = init ? JSON.parse(init.body) : null;
    if (url === "/api/history") return Response.json({ items: [{ id: "have" }], max: 3 });
    if (url === "/api/history/get") return Response.json({ item: { id: body.id } });
    saved.push(body.id);
    return Response.json({});
  }) as any;
  assert.deepEqual(await exportHistory(fake), [{ id: "have" }]);
  const r = await importHistory([{ id: "have" }, { id: "old", updatedAt: 1 }, { id: "new", updatedAt: 3 }, { id: "mid", updatedAt: 2 }], fake);
  assert.deepEqual([r, saved], [{ added: 2, skipped: 1 }, ["mid", "new"]]);
});
