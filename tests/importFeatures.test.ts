import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { extractDocumentText, DocumentError } from "../server/documentText.ts";
import { installSkillUpload } from "../server/skillsLibrary.ts";
import { findProjectorFor, isProjectorFile } from "../server/localEngine.ts";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "sas-"));

function zip(files: Record<string, string>): Buffer {
  const crc32 = (data: Buffer) => {
    let crc = 0xffffffff;
    for (const byte of data) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
    return (crc ^ 0xffffffff) >>> 0;
  };
  const localFiles: Buffer[] = [];
  const centralFiles: Buffer[] = [];
  let localOffset = 0;
  const utf8Flag = 0x0800;

  for (const [name, body] of Object.entries(files)) {
    const nameBytes = Buffer.from(name, "utf8");
    const data = Buffer.from(body, "utf8");
    const crc = crc32(data);
    const local = Buffer.alloc(30 + nameBytes.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(utf8Flag, 6);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    nameBytes.copy(local, 30);
    localFiles.push(local, data);

    const central = Buffer.alloc(46 + nameBytes.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(utf8Flag, 8);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(localOffset, 42);
    nameBytes.copy(central, 46);
    centralFiles.push(central);
    localOffset += local.length + data.length;
  }

  const centralDirectory = Buffer.concat(centralFiles);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(centralFiles.length, 8);
  end.writeUInt16LE(centralFiles.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(localOffset, 16);
  return Buffer.concat([...localFiles, centralDirectory, end]);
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
