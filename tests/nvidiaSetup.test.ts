import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { startNvidiaSetup, nvidiaStatus } from "../server/nvidiaSetup.ts";

test("NVIDIA setup runs the script once, with the engine folder, and reports the result", () => {
  const child: any = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter() });
  const calls: any[] = [];
  const run = ((...a: any[]) => (calls.push(a), child)) as any;
  startNvidiaSetup("setup-nvidia.ps1", "C:\\engine", run);
  startNvidiaSetup("setup-nvidia.ps1", "C:\\engine", run);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0][1].slice(-2), ["-Root", "C:\\engine"]);
  child.stdout.emit("data", "Downloading x\r\n");
  child.emit("close", 1);
  const s = nvidiaStatus();
  assert.deepEqual([s.running, s.done, s.ok, s.log.at(-1)], [false, true, false, "Downloading x"]);
});
