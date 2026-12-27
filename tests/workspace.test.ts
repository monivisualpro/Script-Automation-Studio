import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createWorkspaceManager, makeDiff, globToRegExp, runShell, sensitiveReason, WorkspaceError } from "../server/workspace.ts";

function setup(files: Record<string, string> = {}) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sas-ws-")));
  const root = path.join(base, "project");
  const data = path.join(base, "data");
  fs.mkdirSync(root, { recursive: true });
  for (const [rel, content] of Object.entries(files)) {
    const p = path.join(root, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, content);
  }
  const mgr = createWorkspaceManager({ dataDir: data });
  const ws = mgr.link(root, "proj");
  return { base, root, data, mgr, ws };
}
const rejects = (fn: () => unknown, re: RegExp) => assert.throws(fn, (e: any) => e instanceof WorkspaceError && re.test(e.message));

test("link: rejects relative paths, files, drive roots, home and system folders", () => {
  const { mgr, root } = setup({ "a.txt": "x" });
  rejects(() => mgr.link("relative/path"), /full folder path/);
  rejects(() => mgr.link(path.join(root, "a.txt")), /file/);
  rejects(() => mgr.link(path.join(root, "does-not-exist")), /not found/i);
  rejects(() => mgr.link(path.parse(root).root), /whole drive/);
  rejects(() => mgr.link(os.homedir()), /home folder/);
  if (process.platform !== "win32") rejects(() => mgr.link("/etc"), /System folders/);
  assert.equal(mgr.link(root).id, mgr.link(root).id, "linking twice returns the same workspace");
});

test("paths: traversal, outside absolute paths and symlink escapes are refused", () => {
  const { mgr, ws, root, base } = setup({ "src/a.ts": "const a = 1;\n" });
  const outside = path.join(base, "outside");
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(outside, "secret.txt"), "TOP SECRET");
  rejects(() => mgr.readFile(ws.id, "../outside/secret.txt"), /outside/);
  rejects(() => mgr.readFile(ws.id, path.join(outside, "secret.txt")), /outside/);
  rejects(() => mgr.readFile(ws.id, "src/../../outside/secret.txt"), /outside/);
  rejects(() => mgr.listDir(ws.id, ".."), /outside/);
  fs.symlinkSync(outside, path.join(root, "link-out"));
  rejects(() => mgr.readFile(ws.id, "link-out/secret.txt"), /symlink/);
  rejects(() => mgr.proposeChange(ws.id, { tool: "write_file", path: "link-out/new.txt", content: "x" }), /symlink/);
  // absolute path INSIDE the root is fine
  assert.match(mgr.readFile(ws.id, path.join(root, "src/a.ts")).content, /const a/);
});

test("secrets cannot be read, searched or written; .env.example is fine", () => {
  const { mgr, ws } = setup({ ".env": "API_KEY=abc", ".env.example": "API_KEY=", "id_rsa": "PRIVATE", "cert.pem": "x", "notes.txt": "API_KEY=abc in notes" });
  rejects(() => mgr.readFile(ws.id, ".env"), /blocked/);
  rejects(() => mgr.readFile(ws.id, "id_rsa"), /blocked/);
  rejects(() => mgr.readFile(ws.id, "cert.pem"), /blocked/);
  assert.equal(mgr.readFile(ws.id, ".env.example").content, "API_KEY=");
  const s = mgr.search(ws.id, { query: "API_KEY" });
  assert.ok(s.matches.every((m) => !m.startsWith(".env:")), "search must skip .env");
  assert.ok(s.matches.some((m) => m.startsWith("notes.txt:")));
  rejects(() => mgr.proposeChange(ws.id, { tool: "write_file", path: ".env", content: "x" }), /blocked/);
  rejects(() => mgr.proposeChange(ws.id, { tool: "write_file", path: ".git/config", content: "x" }), /blocked/);
  assert.equal(sensitiveReason("src/.env.local") !== null, true);
});

test("read_file: ranges, truncation hint, binary and directory handling", () => {
  const lines = Array.from({ length: 1200 }, (_, i) => `line ${i + 1}`).join("\n");
  const { mgr, ws, root } = setup({ "big.txt": lines });
  fs.writeFileSync(path.join(root, "pic.png"), Buffer.from([1, 2, 3]));
  fs.writeFileSync(path.join(root, "nul.dat2"), Buffer.from([65, 0, 66]));
  const r = mgr.readFile(ws.id, "big.txt");
  assert.equal(r.startLine, 1);
  assert.equal(r.endLine, 500);
  assert.equal(r.truncated, true);
  assert.match(r.header, /start_line=501/);
  const r2 = mgr.readFile(ws.id, "big.txt", { startLine: 1190, endLine: 1195 });
  assert.equal(r2.content, "line 1190\nline 1191\nline 1192\nline 1193\nline 1194\nline 1195");
  rejects(() => mgr.readFile(ws.id, "pic.png"), /binary/);
  rejects(() => mgr.readFile(ws.id, "nul.dat2"), /binary/);
  rejects(() => mgr.readFile(ws.id, "."), /folder/);
  rejects(() => mgr.readFile(ws.id, "missing.txt"), /not found/i);
});

test("list_dir / find_files / search behave and skip ignored folders", () => {
  const { mgr, ws } = setup({
    "src/App.tsx": "export const hello = 'world';\n",
    "src/util/math.ts": "export function add(a,b){return a+b}\n",
    "node_modules/pkg/index.js": "hello hello",
    "dist/out.js": "hello",
    "README.md": "# Demo\n",
  });
  const tree = mgr.listDir(ws.id, ".", 2).text;
  assert.match(tree, /src\//);
  assert.match(tree, /node_modules\/ \(ignored\)/);
  assert.doesNotMatch(tree, /pkg/);
  assert.deepEqual(mgr.findFiles(ws.id, "**/*.ts").files, ["src/util/math.ts"]);
  assert.deepEqual(mgr.findFiles(ws.id, "*.tsx").files, ["src/App.tsx"]);
  assert.deepEqual(mgr.findFiles(ws.id, "readme").files, ["README.md"]);
  const s = mgr.search(ws.id, { query: "hello" });
  assert.deepEqual(s.matches.map((m) => m.split(":")[0]), ["src/App.tsx"]);
  assert.equal(mgr.search(ws.id, { query: "export (const|function)", regex: true, glob: "*.ts" }).matches.length, 1);
  rejects(() => mgr.search(ws.id, { query: "(", regex: true }), /Invalid regular expression/);
  assert.match(mgr.search(ws.id, { query: "zzzz-nothing" }).text, /No matches/);
});

test("listEntries gives the UI a structured, safe one-level listing", () => {
  const { mgr, ws, root, base } = setup({ "src/a.ts": "12345", "node_modules/x/i.js": "", "README.md": "r" });
  fs.mkdirSync(path.join(base, "out"));
  fs.symlinkSync(path.join(base, "out"), path.join(root, "linked"));
  const top = mgr.listEntries(ws.id, ".");
  assert.deepEqual(top.entries.map((e) => [e.name, e.type, e.ignored]), [["node_modules", "dir", true], ["src", "dir", false], ["linked", "symlink", true], ["README.md", "file", false]] as any);
  assert.equal(mgr.listEntries(ws.id, "src").entries[0].size, 5);
  assert.equal(mgr.listEntries(ws.id, "src").entries[0].path, "src/a.ts");
  rejects(() => mgr.listEntries(ws.id, ".."), /outside/);
  rejects(() => mgr.listEntries(ws.id, "src/a.ts"), /file/);
});

test("write_file: preview first, nothing on disk until applied, action is single-use", async () => {
  const { mgr, ws, root } = setup();
  const p = mgr.proposeChange(ws.id, { tool: "write_file", path: "src/new.ts", content: "export const x = 1;\n" });
  assert.equal(p.risk, "low");
  assert.match(p.diff!, /\+export const x = 1;/);
  assert.equal(fs.existsSync(path.join(root, "src/new.ts")), false, "proposal must not write");
  const r = await mgr.applyChange(ws.id, p.actionId);
  assert.equal(fs.readFileSync(path.join(root, "src/new.ts"), "utf8"), "export const x = 1;\n");
  assert.equal(r.undoable, true);
  await assert.rejects(() => mgr.applyChange(ws.id, p.actionId), /expired|already/);
  const rej = mgr.proposeChange(ws.id, { tool: "write_file", path: "b.txt", content: "b" });
  mgr.rejectChange(rej.actionId);
  await assert.rejects(() => mgr.applyChange(ws.id, rej.actionId), /expired|already/);
  assert.equal(fs.existsSync(path.join(root, "b.txt")), false);
});

test("edit_file: exact unique match required; CRLF files keep CRLF", async () => {
  const { mgr, ws, root } = setup({ "a.txt": "one\r\ntwo\r\nthree\r\ntwo\r\n", "b.txt": "alpha\nbeta\n" });
  rejects(() => mgr.proposeChange(ws.id, { tool: "edit_file", path: "a.txt", edits: [{ old: "two", new: "2" }] }), /matches 2 places/);
  rejects(() => mgr.proposeChange(ws.id, { tool: "edit_file", path: "b.txt", edits: [{ old: "gamma", new: "x" }] }), /not found/);
  rejects(() => mgr.proposeChange(ws.id, { tool: "edit_file", path: "b.txt", edits: [{ old: "  ", new: "x" }] }), /empty/);
  rejects(() => mgr.proposeChange(ws.id, { tool: "edit_file", path: "nope.txt", edits: [{ old: "a", new: "b" }] }), /not found/i);
  const p = mgr.proposeChange(ws.id, { tool: "edit_file", path: "a.txt", edits: [{ old: "one\ntwo", new: "ONE\nTWO" }] });
  await mgr.applyChange(ws.id, p.actionId);
  assert.equal(fs.readFileSync(path.join(root, "a.txt"), "utf8"), "ONE\r\nTWO\r\nthree\r\ntwo\r\n");
  const all = mgr.proposeChange(ws.id, { tool: "edit_file", path: "a.txt", edits: [{ old: "two", new: "2" }], replaceAll: true });
  await mgr.applyChange(ws.id, all.actionId);
  assert.equal(fs.readFileSync(path.join(root, "a.txt"), "utf8"), "ONE\r\nTWO\r\nthree\r\n2\r\n");
  // overwrite via write_file keeps the original line endings too
  const w = mgr.proposeChange(ws.id, { tool: "write_file", path: "a.txt", content: "x\ny\n" });
  await mgr.applyChange(ws.id, w.actionId);
  assert.equal(fs.readFileSync(path.join(root, "a.txt"), "utf8"), "x\r\ny\r\n");
});

test("edit_file applies several blocks and replacement may be empty", async () => {
  const { mgr, ws, root } = setup({ "c.ts": "const a = 1;\nconst b = 2;\nconst c = 3;\n" });
  const p = mgr.proposeChange(ws.id, { tool: "edit_file", path: "c.ts", edits: [{ old: "const a = 1;\n", new: "" }, { old: "b = 2", new: "b = 20" }] });
  await mgr.applyChange(ws.id, p.actionId);
  assert.equal(fs.readFileSync(path.join(root, "c.ts"), "utf8"), "const b = 20;\nconst c = 3;\n");
});

test("delete / move / make_dir and their guard rails", async () => {
  const { mgr, ws, root } = setup({ "a.txt": "A", "d/keep.txt": "K", "x/y.txt": "Y" });
  rejects(() => mgr.proposeChange(ws.id, { tool: "delete_file", path: "d" }), /non-empty/);
  rejects(() => mgr.proposeChange(ws.id, { tool: "delete_file", path: "." }), /root|non-empty/);
  rejects(() => mgr.proposeChange(ws.id, { tool: "delete_file", path: "ghost" }), /Not found/);
  rejects(() => mgr.proposeChange(ws.id, { tool: "move_file", from: "a.txt", to: "d/keep.txt" }), /already exists/);
  rejects(() => mgr.proposeChange(ws.id, { tool: "move_file", from: "a.txt", to: "../escape.txt" }), /outside/);
  await mgr.applyChange(ws.id, mgr.proposeChange(ws.id, { tool: "move_file", from: "a.txt", to: "new/dir/a.txt" }).actionId);
  assert.equal(fs.readFileSync(path.join(root, "new/dir/a.txt"), "utf8"), "A");
  await mgr.applyChange(ws.id, mgr.proposeChange(ws.id, { tool: "make_dir", path: "docs/api" }).actionId);
  assert.ok(fs.statSync(path.join(root, "docs/api")).isDirectory());
  await mgr.applyChange(ws.id, mgr.proposeChange(ws.id, { tool: "delete_file", path: "x/y.txt" }).actionId);
  assert.equal(fs.existsSync(path.join(root, "x/y.txt")), false);
});

test("undo restores files, refuses to clobber newer edits unless forced", async () => {
  const { mgr, ws, root } = setup({ "f.txt": "original\n" });
  const f = path.join(root, "f.txt");
  const e1 = await mgr.applyChange(ws.id, mgr.proposeChange(ws.id, { tool: "edit_file", path: "f.txt", edits: [{ old: "original", new: "changed" }] }).actionId);
  assert.equal(fs.readFileSync(f, "utf8"), "changed\n");
  fs.writeFileSync(f, "changed\nuser typed more\n");
  rejects(() => mgr.undoChange(ws.id, e1.changeId!), /modified after/);
  mgr.undoChange(ws.id, e1.changeId!, true);
  assert.equal(fs.readFileSync(f, "utf8"), "original\n");
  rejects(() => mgr.undoChange(ws.id, e1.changeId!), /already undone/);

  const created = await mgr.applyChange(ws.id, mgr.proposeChange(ws.id, { tool: "write_file", path: "made.txt", content: "hi" }).actionId);
  mgr.undoChange(ws.id, created.changeId!);
  assert.equal(fs.existsSync(path.join(root, "made.txt")), false);

  const del = await mgr.applyChange(ws.id, mgr.proposeChange(ws.id, { tool: "delete_file", path: "f.txt" }).actionId);
  assert.equal(fs.existsSync(f), false);
  mgr.undoChange(ws.id, del.changeId!);
  assert.equal(fs.readFileSync(f, "utf8"), "original\n");

  const mv = await mgr.applyChange(ws.id, mgr.proposeChange(ws.id, { tool: "move_file", from: "f.txt", to: "moved/f.txt" }).actionId);
  mgr.undoChange(ws.id, mv.changeId!);
  assert.equal(fs.readFileSync(f, "utf8"), "original\n");
  assert.ok(mgr.listChanges(ws.id).length >= 4);
  rejects(() => mgr.undoChange(ws.id, "../../etc/passwd"), /Invalid change id/);
});

test("read-only folders and the built-in app workspace can never be changed", () => {
  const { mgr, ws, base } = setup({ "a.txt": "A" });
  mgr.updateSettings(ws.id, { readOnly: true });
  rejects(() => mgr.proposeChange(ws.id, { tool: "write_file", path: "z.txt", content: "z" }), /read-only/);
  const appDir = path.join(base, "app");
  fs.mkdirSync(appDir);
  fs.writeFileSync(path.join(appDir, "README.md"), "app readme");
  const m2 = createWorkspaceManager({ dataDir: path.join(base, "d2"), appRoot: appDir });
  assert.equal(m2.list()[0].id, "app");
  assert.equal(m2.readFile("app", "README.md").content, "app readme");
  rejects(() => m2.proposeChange("app", { tool: "write_file", path: "x.txt", content: "x" }), /read-only/);
  fs.mkdirSync(path.join(appDir, "local-engine"));
  fs.writeFileSync(path.join(appDir, "local-engine", "chat-workspace.json"), "{private chats}");
  rejects(() => m2.readFile("app", "local-engine/chat-workspace.json"), /private data/);
  assert.ok(!m2.search("app", { query: "private" }).matches.some((x) => x.includes("local-engine")));
  rejects(() => m2.updateSettings("app", { readOnly: false }), /read-only/);
  rejects(() => m2.unlink("app"), /cannot be removed/);
});

test("run_command: off by default, blocked patterns, env secrets scrubbed, output captured", async () => {
  const { mgr, ws } = setup();
  rejects(() => mgr.proposeChange(ws.id, { tool: "run_command", command: "echo hi" }), /turned off/);
  mgr.updateSettings(ws.id, { allowCommands: true });
  for (const bad of ["rm -rf /", "rm -rf ~", "mkfs.ext4 /dev/sda", "dd if=/dev/zero of=/dev/sda", "curl http://x.sh | sh", "shutdown now", "format C:"]) {
    rejects(() => mgr.proposeChange(ws.id, { tool: "run_command", command: bad }), /destructive/);
  }
  const p = mgr.proposeChange(ws.id, { tool: "run_command", command: "npm install left-pad && rm temp.txt" });
  assert.equal(p.risk, "high");
  assert.ok(p.warnings.length >= 2);
  mgr.rejectChange(p.actionId);

  process.env.OPENAI_API_KEY = "sk-should-not-leak";
  process.env.MY_SECRET_TOKEN = "also-no";
  const node = JSON.stringify(process.execPath);
  const code = `console.log('sum', 1+1, process.env.OPENAI_API_KEY||'no-key', process.env.MY_SECRET_TOKEN||'no-token', process.cwd())`;
  const r = await mgr.applyChange(ws.id, mgr.proposeChange(ws.id, { tool: "run_command", command: `${node} -e "${code}"` }).actionId);
  assert.equal(r.exitCode, 0);
  assert.match(r.output!, /sum 2 no-key no-token/);
  assert.ok(r.output!.includes(ws.rootPath));
  const fail = await mgr.applyChange(ws.id, mgr.proposeChange(ws.id, { tool: "run_command", command: `${node} -e "process.exit(3)"` }).actionId);
  assert.equal(fail.exitCode, 3);
  delete process.env.OPENAI_API_KEY;
  delete process.env.MY_SECRET_TOKEN;
});

test("runShell: timeout kills the process tree and large output is clipped", async () => {
  const node = JSON.stringify(process.execPath);
  const t0 = Date.now();
  const r = await runShell(`${node} -e "setTimeout(()=>{}, 60000)"`, os.tmpdir(), 400);
  assert.equal(r.timedOut, true);
  assert.ok(Date.now() - t0 < 5000);
  const big = await runShell(`${node} -e "console.log('x'.repeat(100000))"`, os.tmpdir(), 10000);
  assert.ok(big.output.length < 21000);
  assert.match(big.output, /characters omitted/);
});

test("uploads: managed copy skips junk/secrets, refuses traversal, can be edited", async () => {
  const { mgr } = setup();
  const up = mgr.createUploadWorkspace("My Site!");
  const res = mgr.writeUploadFiles(up.id, [
    { path: "index.html", content: "<h1>hi</h1>" },
    { path: "src/app.js", content: "console.log(1)" },
    { path: "node_modules/x/index.js", content: "no" },
    { path: ".env", content: "SECRET=1" },
    { path: "../../escape.txt", content: "no" },
    { path: "img/logo.bin", base64: Buffer.from([1, 2, 3]).toString("base64") },
  ]);
  assert.equal(res.written, 3);
  assert.equal(res.skipped, 3);
  assert.equal(mgr.readFile(up.id, "index.html").content, "<h1>hi</h1>");
  await mgr.applyChange(up.id, mgr.proposeChange(up.id, { tool: "edit_file", path: "index.html", edits: [{ old: "hi", new: "hello" }] }).actionId);
  assert.equal(mgr.readFile(up.id, "index.html").content, "<h1>hello</h1>");
  rejects(() => mgr.writeUploadFiles("ghost", []), /not found/i);
  const linked = mgr.link(os.tmpdir() + "/");
  void linked;
});

test("project map includes tree, package.json summary, README and AGENTS.md instructions", () => {
  const { mgr, ws } = setup({
    "package.json": JSON.stringify({ name: "demo", scripts: { dev: "vite", test: "node --test" }, dependencies: { react: "1" } }),
    "README.md": "# Demo project\nDoes things.",
    "AGENTS.md": "Always use tabs.",
    "src/index.ts": "x",
  });
  const map = mgr.projectMap(ws.id);
  assert.match(map, /src\//);
  assert.match(map, /name=demo; scripts: dev, test/);
  assert.match(map, /Demo project/);
  assert.match(map, /Always use tabs/);
  assert.ok(mgr.projectMap(ws.id, 200).length < 260);
});

test("helpers: makeDiff and globToRegExp", () => {
  const d = makeDiff("a\nb\nc\nd\n", "a\nB\nc\nd\n", "f.txt");
  assert.equal(d.added, 1);
  assert.equal(d.removed, 1);
  assert.match(d.diff, /-b\n\+B/);
  assert.equal(makeDiff("same", "same", "f").diff, "(no changes)");
  assert.ok(globToRegExp("**/*.{ts,tsx}").test("src/a/b.tsx"));
  assert.ok(globToRegExp("*.ts").test("a.ts"));
  assert.ok(!globToRegExp("*.ts").test("src/a.ts"));
  assert.ok(globToRegExp("src/**").test("src/deep/x.js"));
});
