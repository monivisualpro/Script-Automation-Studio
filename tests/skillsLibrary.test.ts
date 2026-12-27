import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import {
  parseSkillMd, normalizeSkillName, readZipEntries, installSkillFiles, installSkillUpload, importSkillFromDirectory,
  scanSkills, removeSkill, setSkillEnabled, readSkillText, buildSkillsPromptForAgent, buildSkillsBlockForChat,
  selectRelevantSkills, cleanRelativePath, SkillError,
} from "../server/skillsLibrary.ts";

// ---- tiny zip writer for fixtures -------------------------------------------------------------------------------
function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let k = 0; k < 8; k++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function makeZip(entries: Array<{ name: string; data: Buffer | string; deflate?: boolean; flags?: number }>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const data = Buffer.isBuffer(e.data) ? e.data : Buffer.from(e.data);
    const comp = e.deflate === false ? data : zlib.deflateRawSync(data);
    const method = e.deflate === false ? 0 : 8;
    const name = Buffer.from(e.name);
    const crc = crc32(data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(e.flags ?? 0, 6); lh.writeUInt16LE(method, 8);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(name.length, 26);
    locals.push(lh, name, comp);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(e.flags ?? 0, 8); ch.writeUInt16LE(method, 10);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(offset, 42);
    centrals.push(ch, name);
    offset += 30 + name.length + comp.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "sas-skills-"));
const SKILL = (name: string, desc: string, body = "# Steps\n1. Do the thing.") => `---\nname: ${name}\ndescription: ${desc}\n---\n\n${body}\n`;

test("parseSkillMd: plain, quoted and folded values", () => {
  const a = parseSkillMd(`---\nname: "pdf-tools"\ndescription: Work with PDF files\n---\nBody here`);
  assert.deepEqual(a.meta, { name: "pdf-tools", description: "Work with PDF files" });
  assert.equal(a.body, "Body here");
  const b = parseSkillMd(`---\nname: x\ndescription: >\n  First part\n  second part\nlicense: MIT\n---\nB`);
  assert.equal(b.meta.description, "First part second part");
  assert.equal(b.meta.license, "MIT");
  assert.deepEqual(parseSkillMd("no front matter").meta, {});
});

test("normalizeSkillName follows Claude's naming rule", () => {
  assert.equal(normalizeSkillName("My Cool Skill!"), "my-cool-skill");
  assert.equal(normalizeSkillName("  --Ab_C--  "), "ab-c");
  assert.equal(normalizeSkillName("x".repeat(100)).length, 64);
});

test("cleanRelativePath blocks escapes and drops junk", () => {
  assert.equal(cleanRelativePath("a\\b/c.md"), "a/b/c.md");
  assert.equal(cleanRelativePath("__MACOSX/a"), null);
  assert.equal(cleanRelativePath(".DS_Store"), null);
  assert.throws(() => cleanRelativePath("../x"), SkillError);
  assert.throws(() => cleanRelativePath("a/../../x"), SkillError);
  assert.throws(() => cleanRelativePath("/etc/passwd"), SkillError);
  assert.throws(() => cleanRelativePath("C:\\Windows\\x"), SkillError);
});

test("install from a zip: folder inside the zip, bundled files, listed afterwards", () => {
  const dir = tmp();
  const zip = makeZip([
    { name: "my-skill/SKILL.md", data: SKILL("My Skill", "Write great release notes when asked") },
    { name: "my-skill/templates/notes.md", data: "# Template" },
    { name: "my-skill/scripts/run.py", data: "print('x')", deflate: false },
    { name: "__MACOSX/._x", data: "junk" },
  ]);
  const r = installSkillUpload("my-skill.zip", zip, { dir });
  assert.equal(r.length, 1);
  assert.equal(r[0].id, "my-skill");
  assert.ok(r[0].warnings.some((w) => /changed to "my-skill"/.test(w)));
  const list = scanSkills({ dir });
  assert.equal(list.length, 1);
  assert.equal(list[0].name, "my-skill");
  assert.deepEqual(list[0].files, ["SKILL.md", "scripts/run.py", "templates/notes.md"]);
  assert.ok(fs.existsSync(path.join(dir, "my-skill", "SKILL.md")));
  assert.ok(!fs.existsSync(path.join(dir, "__MACOSX")));
});

test("install: SKILL.md at the zip root uses the front-matter name; single .md upload works", () => {
  const dir = tmp();
  installSkillUpload("whatever.zip", makeZip([{ name: "SKILL.md", data: SKILL("data-cleaner", "Clean messy CSV files") }]), { dir });
  installSkillUpload("brand-voice.md", Buffer.from(SKILL("brand-voice", "Rewrite text in our brand voice")), { dir });
  assert.deepEqual(scanSkills({ dir }).map((s) => s.name), ["brand-voice", "data-cleaner"]);
});

test("install: a pack with several skills installs each one", () => {
  const dir = tmp();
  const zip = makeZip([
    { name: "pack/a/SKILL.md", data: SKILL("alpha", "Alpha tasks") },
    { name: "pack/b/SKILL.md", data: SKILL("beta", "Beta tasks") },
    { name: "pack/b/ref/notes.txt", data: "n" },
    { name: "pack/README.md", data: "# pack" },
  ]);
  const r = installSkillUpload("pack.zip", zip, { dir });
  assert.deepEqual(r.map((x) => x.name).sort(), ["alpha", "beta"]);
  assert.ok(fs.existsSync(path.join(dir, "beta", "ref", "notes.txt")));
  assert.ok(!fs.existsSync(path.join(dir, "alpha", "README.md")));
});

test("install: duplicate needs overwrite; overwrite replaces old files", () => {
  const dir = tmp();
  const make = (extra: string) => makeZip([{ name: "SKILL.md", data: SKILL("dup", "Duplicate test") }, { name: extra, data: "x" }]);
  installSkillUpload("dup.zip", make("old.txt"), { dir });
  assert.throws(() => installSkillUpload("dup.zip", make("new.txt"), { dir }), /already installed/);
  const r = installSkillUpload("dup.zip", make("new.txt"), { dir, overwrite: true });
  assert.equal(r[0].replaced, true);
  assert.ok(fs.existsSync(path.join(dir, "dup", "new.txt")));
  assert.ok(!fs.existsSync(path.join(dir, "dup", "old.txt")));
});

test("install: missing description is derived with a warning; missing name and description is rejected", () => {
  const dir = tmp();
  const r = installSkillFiles([{ path: "x/SKILL.md", data: Buffer.from("---\nname: derived\n---\n# Title\n\nExplains how to build widgets quickly.\n") }], { dir });
  assert.equal(r[0].description, "Explains how to build widgets quickly.");
  assert.ok(r[0].warnings.length > 0);
  assert.throws(() => installSkillFiles([{ path: "SKILL.md", data: Buffer.from("---\nname: nodesc\n---\n# Only heading\n") }], { dir }), /description/);
  assert.throws(() => installSkillFiles([{ path: "a.txt", data: Buffer.from("x") }], { dir }), /No SKILL\.md/);
});

test("security: zip-slip, absolute paths, encrypted and corrupted zips are rejected, nothing is written outside", () => {
  const dir = tmp();
  const evil = path.join(dir, "..", "sas-evil.txt");
  assert.throws(() => installSkillUpload("e.zip", makeZip([{ name: "SKILL.md", data: SKILL("ok", "ok") }, { name: "../sas-evil.txt", data: "pwn" }]), { dir }), SkillError);
  assert.ok(!fs.existsSync(evil));
  assert.throws(() => installSkillUpload("e.zip", makeZip([{ name: "/abs/x.txt", data: "x" }, { name: "SKILL.md", data: SKILL("ok", "ok") }]), { dir }), SkillError);
  assert.throws(() => readZipEntries(makeZip([{ name: "SKILL.md", data: "x", flags: 1 }])), /Password/);
  const good = makeZip([{ name: "SKILL.md", data: SKILL("ok", "ok") }]);
  const bad = Buffer.from(good); bad[bad.indexOf(Buffer.from("name: ok"))] ^= 0x01; // flip a byte only if stored; deflated: damage payload
  assert.throws(() => readZipEntries(makeZip([{ name: "a.txt", data: "hello world", deflate: false }]).map((b, i, arr) => (i === 40 ? b ^ 0xff : b)) as unknown as Buffer));
  assert.throws(() => installSkillUpload("x.zip", Buffer.from("this is not a zip at all, sorry"), { dir }), SkillError);
});

test("security: zip bomb (huge expansion) is refused", () => {
  const dir = tmp();
  const big = Buffer.alloc(6 * 1024 * 1024, 0x61); // compresses to a few KB, expands to 6 MB (> 5 MB limit)
  assert.throws(() => installSkillUpload("bomb.zip", makeZip([{ name: "SKILL.md", data: SKILL("b", "b") }, { name: "big.txt", data: big }]), { dir }), /larger than|too large/);
});

test("import from a folder on disk copies the skill, skips junk and symlinks", () => {
  const dir = tmp();
  const src = tmp();
  fs.mkdirSync(path.join(src, "my-folder-skill", "refs"), { recursive: true });
  fs.writeFileSync(path.join(src, "my-folder-skill", "SKILL.md"), SKILL("folder-skill", "Imported from a folder"));
  fs.writeFileSync(path.join(src, "my-folder-skill", "refs", "a.md"), "ref");
  fs.writeFileSync(path.join(src, "my-folder-skill", ".DS_Store"), "junk");
  const r = importSkillFromDirectory(src, { dir });
  assert.equal(r[0].name, "folder-skill");
  assert.ok(fs.existsSync(path.join(dir, "folder-skill", "refs", "a.md")));
  assert.ok(!fs.existsSync(path.join(dir, "folder-skill", ".DS_Store")));
  assert.throws(() => importSkillFromDirectory(dir, { dir }), /already inside/);
  assert.throws(() => importSkillFromDirectory(path.join(src, "nope"), { dir }), /does not exist/);
});

test("enable / disable / remove, and removal cannot escape the skills folder", () => {
  const dir = tmp();
  installSkillFiles([{ path: "SKILL.md", data: Buffer.from(SKILL("one", "First skill")) }], { dir });
  installSkillFiles([{ path: "SKILL.md", data: Buffer.from(SKILL("two", "Second skill")) }], { dir });
  setSkillEnabled("one", false, { dir });
  const list = scanSkills({ dir });
  assert.equal(list.find((s) => s.id === "one")!.enabled, false);
  assert.equal(list.find((s) => s.id === "two")!.enabled, true);
  removeSkill("two", { dir });
  assert.deepEqual(scanSkills({ dir }).map((s) => s.id), ["one"]);
  assert.throws(() => removeSkill("../../etc", { dir }), SkillError);
});

test("read_skill returns SKILL.md, bundled text files, and refuses escapes / binary / disabled skills", () => {
  const dir = tmp();
  installSkillFiles([
    { path: "s/SKILL.md", data: Buffer.from(SKILL("reader", "Reads things", "Use templates/t.md for output.")) },
    { path: "s/templates/t.md", data: Buffer.from("TEMPLATE TEXT") },
    { path: "s/bin/tool.exe", data: Buffer.from([0, 1, 2]) },
  ], { dir });
  fs.writeFileSync(path.join(dir, "secret.txt"), "TOP SECRET");
  const skills = scanSkills({ dir });
  const main = readSkillText(skills, "reader");
  assert.match(main, /Use templates\/t\.md/);
  assert.match(main, /templates\/t\.md/);
  assert.match(readSkillText(skills, "reader", "templates/t.md"), /TEMPLATE TEXT/);
  assert.throws(() => readSkillText(skills, "reader", "../secret.txt"), SkillError);
  assert.throws(() => readSkillText(skills, "reader", "bin/tool.exe"), /text files/);
  assert.throws(() => readSkillText(skills, "missing"), /Available skills: reader/);
  setSkillEnabled("reader", false, { dir });
  assert.throws(() => readSkillText(scanSkills({ dir }), "reader"), SkillError);
});

test("agent prompt lists enabled skills (names + descriptions) and explains read_skill; hides disabled ones", () => {
  const dir = tmp();
  installSkillFiles([{ path: "SKILL.md", data: Buffer.from(SKILL("video-hooks", "Write strong YouTube hooks & <titles>")) }], { dir });
  installSkillFiles([{ path: "SKILL.md", data: Buffer.from(SKILL("hidden-one", "Should not show")) }], { dir });
  setSkillEnabled("hidden-one", false, { dir });
  const p = buildSkillsPromptForAgent(scanSkills({ dir }));
  assert.match(p, /<available_skills>/);
  assert.match(p, /video-hooks/);
  assert.match(p, /&lt;titles&gt;/);
  assert.match(p, /read_skill/);
  assert.doesNotMatch(p, /hidden-one/);
  assert.equal(buildSkillsPromptForAgent([]), "");
});

test("chat: matching skill's full instructions are loaded, unrelated skills are only listed", () => {
  const dir = tmp();
  installSkillFiles([{ path: "SKILL.md", data: Buffer.from(SKILL("youtube-hooks", "Write strong YouTube video hooks and openings", "RULE: start with a bold question.")) }], { dir });
  installSkillFiles([{ path: "SKILL.md", data: Buffer.from(SKILL("tax-helper", "Explain income tax forms", "RULE: cite the form number.")) }], { dir });
  const skills = scanSkills({ dir });
  const hit = buildSkillsBlockForChat(skills, "Please write a strong hook for my YouTube video about cats");
  assert.match(hit, /RULE: start with a bold question/);
  assert.doesNotMatch(hit, /cite the form number/);
  assert.match(hit, /tax-helper/);
  const miss = buildSkillsBlockForChat(skills, "What is the capital of France?");
  assert.doesNotMatch(miss, /RULE:/);
  assert.match(miss, /<available_skills>/);
  assert.deepEqual(selectRelevantSkills(skills, "use the tax-helper skill").map((s) => s.name), ["tax-helper"]);
});

test("linked SKILL.md folders are included (source linked) next to the library", () => {
  const dir = tmp();
  const linked = tmp();
  fs.mkdirSync(path.join(linked, "nested", "cool"), { recursive: true });
  fs.writeFileSync(path.join(linked, "nested", "cool", "SKILL.md"), SKILL("cool", "A linked cool skill"));
  const list = scanSkills({ dir, linkedFolders: [linked] });
  assert.equal(list.length, 1);
  assert.equal(list[0].source, "linked");
  assert.match(readSkillText(list, "cool"), /Follow these instructions/);
});
