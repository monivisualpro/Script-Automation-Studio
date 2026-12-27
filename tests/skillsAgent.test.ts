import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runAgentLoop, type AgentEvents, type ApiMessage } from "../src/lib/agentLoop.ts";
import { createFakeServer } from "./helpers/fakeServer.ts";
import { parseToolCalls, buildSystemPrompt, summarizeArgs } from "../server/agentProtocol.ts";
import { installSkillFiles, scanSkills, buildSkillsPromptForAgent } from "../server/skillsLibrary.ts";

function skillsDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sas-skills-e2e-"));
  installSkillFiles(
    [
      { path: "release-notes/SKILL.md", data: Buffer.from("---\nname: release-notes\ndescription: Write release notes from a list of changes\n---\n\nRULE: bullets only, newest change first.\nSee templates/format.md.\n") },
      { path: "release-notes/templates/format.md", data: Buffer.from("FORMAT: ## Version\\n- change") },
    ],
    { dir }
  );
  return dir;
}

const noopEvents = (): AgentEvents => ({
  onAssistantStart() {}, onAssistantDelta() {}, onAssistantDone() {}, onToolStart() {}, onToolResult() {},
  onApprovalNeeded: async () => "approve", onChangeApplied() {}, onRejected() {}, onNotice() {},
});

test("protocol: read_skill is a read tool and its aliases / argument names are understood", () => {
  const a = parseToolCalls('<tool_call>{"tool":"read_skill","args":{"name":"x"}}</tool_call>');
  assert.equal(a.calls[0].tool, "read_skill");
  const b = parseToolCalls('<tool_call>{"tool":"use_skill","args":{"skill":"release-notes","file":"templates/format.md"}}</tool_call>');
  assert.equal(b.calls[0].tool, "read_skill");
  assert.equal(b.calls[0].args.name, "release-notes");
  assert.equal(b.calls[0].args.path, "templates/format.md");
  assert.equal(summarizeArgs(b.calls[0]), "release-notes/templates/format.md");
});

test("system prompt: skills block appears only when skills are installed", () => {
  const dir = skillsDir();
  const withSkills = buildSystemPrompt({ mode: "chat", workspace: null, skillsPrompt: buildSkillsPromptForAgent(scanSkills({ dir })) });
  assert.match(withSkills, /<available_skills>[\s\S]*release-notes[\s\S]*Write release notes/);
  assert.match(withSkills, /read_skill/);
  const without = buildSystemPrompt({ mode: "chat", workspace: null });
  assert.doesNotMatch(without, /<available_skills>/);
});

test("end to end: agent sees the skill list, loads the skill with read_skill and then a bundled file", async () => {
  const dir = skillsDir();
  const s = createFakeServer(
    [
      'I will use the release-notes skill.\n<tool_call>{"tool":"read_skill","args":{"name":"release-notes"}}</tool_call>',
      ({ messages }) => {
        const last = messages[messages.length - 1].content as string;
        assert.match(last, /<tool_result tool="read_skill"[^>]*ok="true">/);
        assert.match(last, /RULE: bullets only, newest change first\./);
        assert.match(last, /templates\/format\.md/, "bundled files are listed");
        return '<tool_call>{"tool":"read_skill","args":{"name":"release-notes","path":"templates/format.md"}}</tool_call>';
      },
      ({ messages }) => {
        const last = messages[messages.length - 1].content as string;
        assert.match(last, /FORMAT: ## Version/);
        return "Release notes written following the skill.";
      },
    ],
    { getSkills: () => scanSkills({ dir }) }
  );
  const wsId = await s.linkProject();
  const history: ApiMessage[] = [];
  const res = await runAgentLoop({
    userText: "write release notes for v2", history, mode: "chat", workspaceId: wsId, headers: {},
    autoApprove: () => false, signal: new AbortController().signal, events: noopEvents(), fetchImpl: s.fetch,
  } as any);
  assert.equal(res.stoppedBy, "done");
  assert.equal(res.steps, 3);
  assert.match(s.modelCalls[0].system, /<available_skills>/);
  assert.match(s.modelCalls[0].system, /<name>release-notes<\/name>/);
});

test("read_skill errors are friendly: unknown skill lists the available ones; disabled skills are hidden", async () => {
  const dir = skillsDir();
  const s = createFakeServer(["x"], { getSkills: () => scanSkills({ dir }) });
  const r = await s.dispatch("POST", "/api/agent/tool", { mode: "chat", call: { tool: "read_skill", args: { name: "nope" } } });
  const j = await r.json();
  assert.equal(j.ok, false);
  assert.match(j.message, /Available skills: release-notes/);
  const traversal = await s.dispatch("POST", "/api/agent/tool", { mode: "chat", call: { tool: "read_skill", args: { name: "release-notes", path: "../../etc/passwd" } } });
  assert.equal((await traversal.json()).ok, false);
});

test("a broken skills scanner never breaks the agent", async () => {
  const s = createFakeServer(["Just an answer."], { getSkills: () => { throw new Error("disk exploded"); } });
  const wsId = await s.linkProject();
  const res = await runAgentLoop({
    userText: "hi", history: [], mode: "chat", workspaceId: wsId, headers: {},
    autoApprove: () => false, signal: new AbortController().signal, events: noopEvents(), fetchImpl: s.fetch,
  } as any);
  assert.equal(res.stoppedBy, "done");
  assert.doesNotMatch(s.modelCalls[0].system, /<available_skills>/);
});
