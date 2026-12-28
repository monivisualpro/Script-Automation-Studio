import test from "node:test";
import assert from "node:assert/strict";
import { makeBackup, restoreBackup } from "../src/lib/backup.ts";

const store = (init: Record<string, string> = {}, failOn = "") => {
  const m = new Map(Object.entries(init));
  return { m, getItem: (k: string) => m.get(k) ?? null, removeItem: (k: string) => void m.delete(k),
    setItem: (k: string, v: string) => { if (k === failOn) throw new Error("quota"); m.set(k, v); } };
};
const CHATS = "sas_desktop_chat_sessions_v1";

test("backup leaves out API keys; restore merges, deletes nothing and is all-or-nothing", () => {
  const old = store({ [CHATS]: JSON.stringify([{ id: "a", updatedAt: 1, t: "old" }, { id: "b", updatedAt: 5 }]), "saved-prompts": "[]", script_automation_active_provider_config: '{"apiKey":"SECRET"}' });
  const file = makeBackup(old);
  assert.ok(!file.includes("SECRET"));
  const now = store({ [CHATS]: JSON.stringify([{ id: "a", updatedAt: 9, t: "new" }, { id: "c", updatedAt: 2 }]) });
  restoreBackup(now, file);
  const chats = JSON.parse(now.m.get(CHATS)!);
  assert.deepEqual(chats.map((c: any) => c.id).sort(), ["a", "b", "c"]);
  assert.equal(chats.find((c: any) => c.id === "a").t, "new");
  assert.throws(() => restoreBackup(now, "{}"), /backup file/);
  const full = store({}, "saved-prompts");
  assert.throws(() => restoreBackup(full, file), /nothing was changed/);
  assert.equal(full.m.size, 0);
});
