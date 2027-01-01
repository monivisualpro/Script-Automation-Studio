import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { buildSync } from "esbuild";

/**
 * Start-up smoke test: bundles the real server.ts exactly like `npm run build`, starts it against a minimal fake
 * Express, and calls a few real route handlers. It fails when the server would crash while starting (a route registered
 * with an undefined handler, a variable used before it is declared, a bad import, ...), which unit tests with faked
 * wiring cannot see.
 */
const root = process.cwd();
const stubs = path.join(root, "tests", "helpers", "startupStubs");

function startServer(extraEnv: Record<string, string> = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sas-smoke-"));
  const bundle = path.join(tmp, "server.cjs");
  buildSync({ entryPoints: [path.join(root, "server.ts")], bundle: true, platform: "node", format: "cjs", packages: "external", outfile: bundle, logLevel: "silent" });
  const skillZipBase64 = Buffer.from("---\nname: smoke-skill\ndescription: Used by the start-up smoke test\n---\nBody").toString("base64");
  const driver = `
    require(${JSON.stringify(bundle)});
    setTimeout(async () => {
      const app = globalThis.__SMOKE_APP;
      if (!app) { console.log("RESULT " + JSON.stringify({ started: false })); process.exit(0); }
      const out = { started: true, routes: app.routes };
      out.library = await app.dispatch("GET", "/api/skills/library");
      out.upload = await app.dispatch("POST", "/api/skills/upload", { fileName: "smoke-skill.md", dataBase64: ${JSON.stringify(skillZipBase64)} });
      out.toggle = await app.dispatch("POST", "/api/skills/toggle", { id: "smoke-skill", enabled: false });
      out.remove = await app.dispatch("POST", "/api/skills/remove", { id: "smoke-skill" });
      out.engine = await app.dispatch("GET", "/api/local-engine/status");
      out.kp = await app.dispatch("GET", "/api/user/key-protection");
      out.protect = await app.dispatch("POST", "/api/user/protect-keys", {});
      out.hSave = await app.dispatch("POST", "/api/history/save", { type: "script", title: "Smoke script", data: { rawScript: "r", polishedScript: "Polished text" } });
      out.hList = await app.dispatch("GET", "/api/history");
      const hid = out.hSave.body && out.hSave.body.saved && out.hSave.body.saved.id;
      out.hGet = await app.dispatch("POST", "/api/history/get", { id: hid });
      out.hBad = await app.dispatch("POST", "/api/history/get", { id: "../../secret" });
      out.hDel = await app.dispatch("POST", "/api/history/delete", { id: hid });
      console.log("RESULT " + JSON.stringify(out));
      process.exit(0);
    }, 400);
  `;
  const r = spawnSync(process.execPath, ["-e", driver], {
    cwd: tmp,
    encoding: "utf8",
    timeout: 30000,
    env: { ...process.env, NODE_PATH: stubs, NODE_ENV: "production", HOST: "127.0.0.1", PORT: "0", AUTO_OPEN_BROWSER: "0", CI: "1", ...extraEnv },
  });
  const all = `${r.stdout}\n${r.stderr}`;
  const m = /RESULT (.*)/.exec(r.stdout || "");
  return { all, result: m ? JSON.parse(m[1]) : null, tmp };
}

test("the real server starts without crashing and registers its routes", () => {
  const { all, result } = startServer();
  assert.ok(!/UNCAUGHT EXCEPTION|Error:/.test(all.replace(/RESULT .*/, "")), `server printed an error while starting:\n${all.slice(0, 800)}`);
  assert.ok(result && result.started, `server did not start:\n${all.slice(0, 800)}`);
  for (const route of [
    "POST /api/generate",
    "POST /api/generate-scenes",
    "POST /api/regenerate-scene",
    "POST /api/agent/step",
    "POST /api/agent/tool",
    "GET /api/skills/library",
    "POST /api/skills/upload",
    "POST /api/local-engine/engine-dir",
    "POST /api/local-engine/start",
  ]) {
    assert.ok(result.routes.includes(route), `missing route ${route}`);
  }
  assert.ok(result.routes.length > 40);
});

test("real skills routes work inside the real server (list, upload, disable, delete)", () => {
  const { result, all } = startServer();
  assert.ok(result, all.slice(0, 500));
  assert.equal(result.library.status, 200);
  assert.ok(Array.isArray(result.library.body.skills));
  assert.match(result.library.body.dir, /skills$/);
  assert.equal(result.upload.status, 200);
  assert.deepEqual(result.upload.body.installed.map((s: any) => s.name), ["smoke-skill"]);
  assert.equal(result.toggle.status, 200);
  assert.equal(result.toggle.body.skills.find((s: any) => s.id === "smoke-skill").enabled, false);
  assert.equal(result.remove.status, 200);
  assert.equal(result.remove.body.skills.some((s: any) => s.id === "smoke-skill"), false);
});

test("local engine status exposes the engine folder, skills folder and GPU field", () => {
  const { result } = startServer();
  assert.ok(result);
  const body = result.engine.body;
  assert.equal(result.engine.status, 200, JSON.stringify(result.engine).slice(0, 300));
  assert.match(body.skillsDir, /skills$/);
  assert.ok("gpu" in body);
  assert.match(body.binDir, /bin$/);
});

test("real history routes work inside the real server (save, list, open, reject bad ids, delete)", () => {
  const { result, all } = startServer();
  assert.ok(result, all.slice(0, 500));
  assert.equal(result.hSave.status, 200);
  assert.equal(result.hList.body.items.length, 1);
  assert.equal(result.hList.body.items[0].title, "Smoke script");
  assert.match(result.hList.body.dir, /history$/);
  assert.equal(result.hGet.body.item.data.polishedScript, "Polished text");
  assert.equal(result.hBad.status, 400);
  assert.deepEqual(result.hDel.body.items, []);
});

test("key protection: status route works; on a system without a backend, protecting is refused politely", () => {
  const { result, all } = startServer({ SECURE_KEYS: "off" });
  assert.ok(result, all.slice(0, 500));
  assert.equal(result.kp.status, 200);
  assert.equal(result.kp.body.available, false); // Linux CI: no Windows DPAPI / Electron keychain
  assert.deepEqual(result.kp.body.protectedKeys, []);
  assert.equal(result.protect.status, 400);
  assert.match(result.protect.body.error, /cannot protect keys/);
});

test("a protected key that cannot be unlocked on this machine does not crash start-up and is never used", () => {
  const { result, all } = startServer({ GEMINI_API_KEY: "enc:v1:dpapi:" + "ab".repeat(40), SECURE_KEYS: "off" });
  assert.ok(result && result.started, all.slice(0, 500));
  assert.match(all, /Could not unlock GEMINI_API_KEY/);
});

test("with HOST=0.0.0.0 and a password set, the server still starts", () => {
  const { result, all } = startServer({ HOST: "0.0.0.0", APP_ACCESS_PASSWORD: "secret" });
  assert.ok(result && result.started, all.slice(0, 500));
  assert.match(all, /SECURITY WARNING/);
  assert.match(all, /password .*is required/i);
});

// ---------------------------------------------------------------------------------------------------------------------
// Real server routes + real prompts + a fake AI model over real HTTP (scripts/fake-llm.mjs).
// This is the part unit tests cannot see: do the prompts the server really builds get answers it can use?
// ---------------------------------------------------------------------------------------------------------------------
import { spawn, type ChildProcess } from "node:child_process";
import net from "node:net";

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address() as net.AddressInfo;
      s.close(() => resolve(port));
    });
  });
}

async function withFakeAi(mode: "good" | "flaky", driverBody: string): Promise<{ result: any; log: string }> {
  const port = await freePort();
  const llm: ChildProcess = spawn(process.execPath, [path.join(root, "scripts", "fake-llm.mjs")], {
    env: { ...process.env, PORT: String(port), FAKE_LLM_MODE: mode },
    stdio: "ignore",
  });
  try {
    for (let i = 0; i < 50; i++) {
      try {
        if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) break;
      } catch {
        await new Promise((r) => setTimeout(r, 100));
      }
    }
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sas-smoke-ai-"));
    const bundle = path.join(tmp, "server.cjs");
    buildSync({ entryPoints: [path.join(root, "server.ts")], bundle: true, platform: "node", format: "cjs", packages: "external", outfile: bundle, logLevel: "silent" });
    const driver = `
      require(${JSON.stringify(bundle)});
      setTimeout(async () => {
        const app = globalThis.__SMOKE_APP;
        const hdr = { "x-standalone-mode": "true", "x-provider-type": "local", "x-provider-baseurl": "http://127.0.0.1:${port}/v1", "x-provider-model": "fake-llm" };
        const out = {};
        try { ${driverBody} } catch (e) { out.driverError = String(e && e.stack || e); }
        console.log("RESULT " + JSON.stringify(out));
        process.exit(0);
      }, 400);
    `;
    const child = spawn(process.execPath, ["-e", driver], {
      cwd: tmp,
      env: { ...process.env, NODE_PATH: stubs, NODE_ENV: "production", HOST: "127.0.0.1", PORT: "0", AUTO_OPEN_BROWSER: "0", CI: "1", AI_PROVIDER: "local", LOCAL_LLM_URL: `http://127.0.0.1:${port}/v1`, LOCAL_LLM_MODEL: "fake-llm" },
    });
    let all = "";
    child.stdout.on("data", (d) => (all += d));
    child.stderr.on("data", (d) => (all += d));
    await new Promise<void>((resolve) => {
      const t = setTimeout(() => { child.kill(); resolve(); }, 90000);
      child.on("exit", () => { clearTimeout(t); resolve(); });
    });
    const m = /RESULT (.*)/.exec(all);
    return { result: m ? JSON.parse(m[1]) : null, log: all };
  } finally {
    llm.kill();
  }
}

const TRANSCRIPT = "A fox crosses a frozen lake at dawn. It stops and listens. Far away a bell rings. The fox runs into the pine forest. Snow starts to fall again. By evening the lake is quiet. The fox sleeps under an old tree. Morning comes with golden light. ".repeat(3);
const wc = (t: string) => (t.trim() ? t.trim().split(/\s+/).length : 0);

test("real server + fake AI: storyboard (JSON and live stream), script, and a long script written in parts", async () => {
  const { result, log } = await withFakeAi(
    "good",
    `
      out.scenes = await app.dispatch("POST", "/api/generate-scenes", { transcript: ${JSON.stringify(TRANSCRIPT)}, numScenes: 7, promptLineCount: 6 }, hdr);
      out.scenesStream = await app.dispatch("POST", "/api/generate-scenes", { transcript: ${JSON.stringify(TRANSCRIPT)}, numScenes: 5, promptLineCount: 6, stream: true }, hdr);
      out.script = await app.dispatch("POST", "/api/generate", { rawScript: "Notes about healthy sleep habits for adults.", transformation: "english", wordCount: 200 }, hdr);
      out.scriptStream = await app.dispatch("POST", "/api/generate", { rawScript: "Notes about healthy sleep habits for adults.", transformation: "english", wordCount: 60, stream: true }, hdr);
      out.long = await app.dispatch("POST", "/api/generate", { rawScript: ${JSON.stringify(TRANSCRIPT)}, transformation: "english", wordCount: 2000 }, hdr);
    `
  );
  assert.ok(result && !result.driverError, `${result?.driverError}\n${log.slice(0, 800)}`);

  assert.equal(result.scenes.status, 200, JSON.stringify(result.scenes).slice(0, 400));
  assert.equal(result.scenes.body.requested, 7);
  assert.equal(result.scenes.body.generated, 7);
  assert.deepEqual(result.scenes.body.failed, []);
  assert.deepEqual(result.scenes.body.scenes.map((s: any) => s.id), [1, 2, 3, 4, 5, 6, 7]);
  assert.ok(result.scenes.body.scenes.every((s: any) => /cinematic detail for scene \d/.test(s.text) && s.text.split("\n").length >= 2), "every scene has several lines of text");

  const events = result.scenesStream.stream.split("\n\n").filter((l: string) => l.startsWith("data: ")).map((l: string) => JSON.parse(l.slice(6)));
  assert.equal(events[0].type, "start");
  assert.equal(events.filter((e: any) => e.type === "scene" && e.scene.text).length, 5);
  assert.equal(events[events.length - 1].type, "done");
  assert.equal(events[events.length - 1].generated, 5);

  assert.equal(result.script.status, 200, JSON.stringify(result.script).slice(0, 400));
  const scriptWords = wc(result.script.body.polishedScript);
  assert.ok(scriptWords >= 150 && scriptWords <= 260, `script has ${scriptWords} words (asked 200)`);

  const sEvents = result.scriptStream.stream.split("\n\n").filter((l: string) => l.startsWith("data: ")).map((l: string) => JSON.parse(l.slice(6)));
  assert.equal(sEvents[0].type, "start");
  assert.ok(sEvents.filter((e: any) => e.type === "delta").length >= 20, "script text arrives as many small pieces");
  assert.equal(sEvents[sEvents.length - 1].type, "done");

  assert.equal(result.long.status, 200, JSON.stringify(result.long).slice(0, 400));
  const longWords = wc(result.long.body.polishedScript);
  assert.ok(longWords >= 1500 && longWords <= 2600, `long script has ${longWords} words (asked 2000)`);
});

test("real server + a sloppy AI model (skips scenes, repeats paragraphs): the app still delivers every scene and no repeated block", async () => {
  const { result, log } = await withFakeAi(
    "flaky",
    `
      out.scenes = await app.dispatch("POST", "/api/generate-scenes", { transcript: ${JSON.stringify(TRANSCRIPT)}, numScenes: 9, promptLineCount: 6 }, hdr);
      out.script = await app.dispatch("POST", "/api/generate", { rawScript: "Notes about healthy sleep habits for adults.", transformation: "english", wordCount: 120 }, hdr);
    `
  );
  assert.ok(result && !result.driverError, `${result?.driverError}\n${log.slice(0, 800)}`);
  assert.equal(result.scenes.status, 200, JSON.stringify(result.scenes).slice(0, 400));
  assert.equal(result.scenes.body.generated, 9, `generated ${result.scenes.body.generated}, failed ${JSON.stringify(result.scenes.body.failed)}`);
  assert.deepEqual(result.scenes.body.failed, []);

  assert.equal(result.script.status, 200, JSON.stringify(result.script).slice(0, 400));
  const text: string = result.script.body.polishedScript;
  const firstBlock = text.trim().split(/\s+/).slice(0, 25).join(" ");
  assert.equal(text.split(firstBlock).length - 1, 1, "the repeated paragraph was removed");
});
