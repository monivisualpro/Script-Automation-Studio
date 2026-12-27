import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createWorkspaceManager, normalizePathInput } from "../server/workspace.ts";

function setup() {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sas-inspect-")));
  const proj = path.join(base, "My Projects", "web app");
  fs.mkdirSync(path.join(proj, "src/components"), { recursive: true });
  fs.writeFileSync(path.join(proj, "src/app.ts"), "x");
  fs.writeFileSync(path.join(proj, "src/components/Button.tsx"), "x");
  fs.writeFileSync(path.join(proj, "README.md"), "# r");
  fs.mkdirSync(path.join(proj, ".git"));
  fs.writeFileSync(path.join(proj, ".git/HEAD"), "ref: refs/heads/feature/login\n");
  const mgr = createWorkspaceManager({ dataDir: path.join(base, "data") });
  return { base, proj, mgr };
}

test("normalizePathInput: quotes, file:// URLs, ~, trailing punctuation", () => {
  assert.equal(normalizePathInput('  "C:\\Users\\Me\\My App"  '), "C:\\Users\\Me\\My App");
  assert.equal(normalizePathInput("file:///C:/Users/Me/app"), "C:/Users/Me/app");
  assert.equal(normalizePathInput("file:///home/me/my%20app"), "/home/me/my app");
  assert.equal(normalizePathInput("file://server/share/docs"), "\\\\server\\share\\docs");
  assert.equal(normalizePathInput("~/code"), path.join(os.homedir(), "code"));
  assert.equal(normalizePathInput("/home/me/app."), "/home/me/app");
  assert.equal(normalizePathInput("/home/me/app,"), "/home/me/app");
  assert.equal(normalizePathInput("`/srv/site`"), "/srv/site");
});

test("inspectPath finds folders and files, with and without spaces in the path", () => {
  const { proj, mgr } = setup();
  const dir = mgr.inspectPath(proj);
  assert.equal(dir.exists, true);
  assert.equal(dir.kind, "dir");
  assert.equal(dir.name, "web app");
  assert.equal(dir.folder, proj);
  assert.equal(dir.blocked, null);
  const file = mgr.inspectPath(path.join(proj, "src/app.ts"));
  assert.equal(file.kind, "file");
  assert.equal(file.folder, path.join(proj, "src"));
  assert.equal(file.file, "app.ts");
  assert.equal(mgr.inspectPath(path.join(proj, "nope")).exists, false);
  assert.equal(mgr.inspectPath("relative/path").exists, false);
});

test("inspectPath(shorten) drops trailing words so a path followed by a request still resolves", () => {
  const { proj, mgr } = setup();
  const r = mgr.inspectPath(`${proj} please fix the login bug`, true);
  assert.equal(r.exists, true);
  assert.equal(r.matched, proj, "the longest EXISTING prefix is returned so the UI knows which text was the path");
  assert.equal(mgr.inspectPath(`${proj} please fix`, false).exists, false, "without shorten the full string is tried only");
  assert.equal(mgr.inspectPath(`${proj}, then compare`, true).matched, proj);
});

test("inspectPath flags blocked folders and recognises paths inside an already linked folder", () => {
  const { base, proj, mgr } = setup();
  assert.ok(mgr.inspectPath(os.homedir()).blocked, "home folder cannot be linked");
  if (process.platform !== "win32") assert.ok(mgr.inspectPath("/etc").blocked);
  assert.equal(mgr.inspectPath(proj).insideId, null);
  const ws = mgr.link(proj);
  const inside = mgr.inspectPath(path.join(proj, "src/components"));
  assert.equal(inside.insideId, ws.id);
  assert.equal(inside.insideRel, "src/components");
  const root = mgr.inspectPath(proj);
  assert.equal(root.insideRel, ".");
  assert.equal(mgr.inspectPath(path.join(base, "My Projects")).insideId, null, "a PARENT of a linked folder is not inside it");
});

test("quickFind powers @ mentions: ranks names, finds folders, skips secrets and ignored folders", () => {
  const { proj, mgr } = setup();
  fs.writeFileSync(path.join(proj, ".env"), "SECRET=1");
  fs.mkdirSync(path.join(proj, "node_modules/btn"), { recursive: true });
  fs.writeFileSync(path.join(proj, "node_modules/btn/index.js"), "x");
  fs.writeFileSync(path.join(proj, "src/button-utils.ts"), "x");
  const ws = mgr.link(proj);
  const r = mgr.quickFind(ws.id, "button").map((x) => x.path);
  assert.deepEqual(r.slice(0, 2).sort(), ["src/button-utils.ts", "src/components/Button.tsx"].sort());
  assert.ok(!r.some((p) => p.includes("node_modules")));
  assert.ok(mgr.quickFind(ws.id, "comp").some((x) => x.path === "src/components" && x.type === "dir"));
  assert.ok(!mgr.quickFind(ws.id, "env").some((x) => x.path === ".env"));
  assert.ok(mgr.quickFind(ws.id, "").length > 0, "empty query lists the top level");
  assert.deepEqual(mgr.quickFind(ws.id, "zzzzzz"), []);
  assert.ok(mgr.quickFind(ws.id, "app").some((x) => x.path === "src/app.ts"));
});

test("gitBranch reads .git/HEAD without needing git", () => {
  const { proj, mgr } = setup();
  const ws = mgr.link(proj);
  assert.equal(mgr.gitBranch(ws.id), "feature/login");
  fs.writeFileSync(path.join(proj, ".git/HEAD"), "0123456789abcdef0123456789abcdef01234567\n");
  assert.equal(mgr.gitBranch(ws.id), "detached 0123456");
  fs.rmSync(path.join(proj, ".git"), { recursive: true });
  assert.equal(mgr.gitBranch(ws.id), null);
});
