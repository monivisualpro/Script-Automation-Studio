import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  saveHistory, listHistory, getHistory, deleteHistory, duplicateHistory, renameHistory, clearHistory, HistoryError, HISTORY_LIMITS,
} from "../server/historyStore.ts";

const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), "sas-hist-")), "history");

test("save, list (newest first, with preview), get", async () => {
  const dir = tmp();
  const a = saveHistory(dir, { type: "script", title: "First", data: { rawScript: "raw", polishedScript: "The   polished\ntext" } });
  await new Promise((r) => setTimeout(r, 5));
  const b = saveHistory(dir, { type: "storyboard", title: "Second", data: { transcript: "t", scenes: [{ id: 1, text: "" }, { id: 2, text: "A fox runs" }] } });
  const list = listHistory(dir);
  assert.deepEqual(list.map((x) => x.title), ["Second", "First"]);
  assert.equal(list[1].preview, "The polished text");
  assert.equal(list[0].preview, "2 scenes. A fox runs");
  assert.deepEqual(getHistory(dir, a.id).data, { rawScript: "raw", polishedScript: "The   polished\ntext" });
  assert.equal(b.type, "storyboard");
});

test("updating with the same id keeps createdAt and does not create a second item", async () => {
  const dir = tmp();
  const a = saveHistory(dir, { type: "script", title: "v1", data: { x: 1 } });
  await new Promise((r) => setTimeout(r, 5));
  const b = saveHistory(dir, { id: a.id, type: "script", title: "v2", data: { x: 2 } });
  assert.equal(listHistory(dir).length, 1);
  assert.equal(b.createdAt, a.createdAt);
  assert.ok(b.updatedAt > a.updatedAt);
  assert.equal(getHistory(dir, a.id).title, "v2");
});

test("duplicate, rename, delete, clear", () => {
  const dir = tmp();
  const a = saveHistory(dir, { type: "script", title: "Orig", data: { k: "v" } });
  const d = duplicateHistory(dir, a.id);
  assert.equal(d.title, "Orig (copy)");
  assert.notEqual(d.id, a.id);
  renameHistory(dir, a.id, "Renamed");
  assert.equal(getHistory(dir, a.id).title, "Renamed");
  deleteHistory(dir, a.id);
  assert.equal(listHistory(dir).length, 1);
  assert.throws(() => deleteHistory(dir, a.id), /not found/);
  assert.equal(clearHistory(dir), 1);
  assert.deepEqual(listHistory(dir), []);
});

test("security: ids cannot escape the folder; bad input is rejected", () => {
  const dir = tmp();
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "..", "secret.json"), "{}");
  for (const id of ["../secret", "..\\secret", "a/b", "", "x", "../../etc/passwd"]) {
    assert.throws(() => getHistory(dir, id), HistoryError, id);
  }
  assert.throws(() => saveHistory(dir, { type: "nope" as any, data: {} }), /Unknown history type/);
  assert.throws(() => saveHistory(dir, { type: "script", data: null as any }), /Missing data/);
  assert.throws(() => saveHistory(dir, { id: "../evil", type: "script", data: {} }), HistoryError);
});

test("an item over 4 MB is refused with a clear error; a damaged file is skipped, not fatal", () => {
  const dir = tmp();
  assert.throws(() => saveHistory(dir, { type: "script", data: { big: "x".repeat(HISTORY_LIMITS.maxItemBytes + 10) } }), /too large/);
  saveHistory(dir, { type: "script", title: "ok", data: { a: 1 } });
  fs.writeFileSync(path.join(dir, "broken-file-0001.json"), "{not json");
  assert.equal(listHistory(dir).length, 1);
});

test("the oldest items are removed beyond the limit", () => {
  const dir = tmp();
  for (let i = 0; i < HISTORY_LIMITS.maxItems + 5; i++) saveHistory(dir, { type: "script", title: `t${i}`, data: { i } });
  assert.equal(listHistory(dir).length, HISTORY_LIMITS.maxItems);
});

test("Urdu titles and text survive", () => {
  const dir = tmp();
  const s = saveHistory(dir, { type: "script", title: "اردو اسکرپٹ", data: { polishedScript: "یہ ایک مثال ہے" } });
  assert.equal(getHistory(dir, s.id).title, "اردو اسکرپٹ");
});
