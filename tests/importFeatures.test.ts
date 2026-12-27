import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { extractDocumentText, DocumentError } from "../server/documentText.ts";
import { installSkillUpload } from "../server/skillsLibrary.ts";
import { findProjectorFor, isProjectorFile } from "../server/localEngine.ts";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "sas-"));

function zip(files: Record<string, string>): Buffer {
  const dir = tmp();
  for (const [name, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), body);
  }
  execFileSync("zip", ["-qr", "out.zip", ...Object.keys(files)], { cwd: dir });
  return fs.readFileSync(path.join(dir, "out.zip"));
}

test("reads .docx text and rejects legacy .doc", async () => {
  const docx = zip({
    "word/document.xml": '<w:document><w:p><w:r><w:t>Hello &amp; welcome</w:t></w:r></w:p><w:p><w:r><w:t xml:space="preserve">اردو </w:t><w:tab/><w:t>two</w:t></w:r></w:p></w:document>',
  });
  assert.equal(await extractDocumentText(docx, "a.DOCX"), "Hello & welcome\nاردو \ttwo");
  await assert.rejects(extractDocumentText(docx, "a.doc"), DocumentError);
  await assert.rejects(extractDocumentText(Buffer.from("junk"), "a.docx"), DocumentError);
});

test("installs .skill, .skills, .md and .zip without a SKILL.md", () => {
  const md = "---\nname: hook-writer\ndescription: Writes hooks\n---\nDo it.";
  for (const [file, data] of [
    ["a.skills", Buffer.from(md)],
    ["a.skill", Buffer.from(md)],
    ["a.md", Buffer.from(md)],
    ["a.zip", zip({ "pack/hook.md": md, "pack/README.md": "# readme" })],
    ["a.zip", zip({ "hook.skills": md })],
  ] as const) {
    assert.equal(installSkillUpload(file, data, { dir: tmp() })[0].name, "hook-writer", file);
  }
  const two = zip({ "a.md": md, "b.md": md.replace("hook-writer", "title-writer") });
  assert.equal(installSkillUpload("two.zip", two, { dir: tmp() }).length, 2);
  assert.throws(() => installSkillUpload("x.zip", zip({ "notes.txt": "hi" }), { dir: tmp() }), /No SKILL.md/);
});

test("mmproj files are paired with their own model only", () => {
  assert.ok(isProjectorFile("mmproj-model-f16.gguf"));
  const lm = ["pub/gemma/gemma-3-4b-it-Q4_K_M.gguf", "pub/gemma/mmproj-model-f16.gguf", "pub/q/Qwen3-4B-Q4_K_M.gguf"];
  assert.equal(findProjectorFor(lm[0], lm), lm[1]);
  assert.equal(findProjectorFor(lm[2], lm), undefined);
  const flat = ["Qwen2.5-VL-7B-Instruct-Q4_K_M.gguf", "mmproj-Qwen2.5-VL-7B-Instruct-f16.gguf", "Qwen3-4B-Q4_K_M.gguf"];
  assert.equal(findProjectorFor(flat[0], flat), flat[1]);
  assert.equal(findProjectorFor(flat[2], flat), undefined);
});
