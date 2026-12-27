import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { runAgentLoop, visibleStreamText, extractStreamingWrite, needsContinuation, announcesUnfinishedAction, hasOpenChecklist, type AgentEvents, type ApiMessage, type ApprovalDecision } from "../src/lib/agentLoop.ts";
import { createFakeServer } from "./helpers/fakeServer.ts";

function recorder(decide: (call: any, preview: any) => ApprovalDecision | Promise<ApprovalDecision> = () => "approve") {
  const log: string[] = [];
  const state = { assistantText: [] as string[], applied: [] as any[], toolResults: [] as any[], notices: [] as string[], approvals: [] as any[] };
  const events: AgentEvents = {
    onAssistantStart: () => log.push("assistant-start"),
    onAssistantDelta: () => {},
    onAssistantDone: (i) => { log.push("assistant-done"); state.assistantText.push(i.text); },
    onToolStart: (c) => log.push(`tool:${c.tool}`),
    onToolResult: (c, r) => { log.push(`result:${c.tool}:${r.ok}`); state.toolResults.push(r); },
    onApprovalNeeded: async (c, p) => { log.push(`approval:${c.tool}`); state.approvals.push(p); return decide(c, p); },
    onChangeApplied: (c, _p, r) => { log.push(`applied:${c.tool}:${r.ok}`); state.applied.push(r); },
    onRejected: (c) => log.push(`rejected:${c.tool}`),
    onNotice: (m) => state.notices.push(m),
  };
  return { events, log, state };
}

async function run(server: ReturnType<typeof createFakeServer>, over: Partial<Parameters<typeof runAgentLoop>[0]> & { rec: ReturnType<typeof recorder> }) {
  const wsId = await server.linkProject();
  const history: ApiMessage[] = [];
  const ac = new AbortController();
  const res = await runAgentLoop({
    userText: "do the thing", history, mode: "agent", workspaceId: wsId, headers: {}, autoApprove: () => false,
    signal: ac.signal, events: over.rec.events, fetchImpl: server.fetch, ...over,
  } as any);
  return { res, history, wsId, ac };
}

test("chat mode: model reads a file, then answers; history alternates correctly", async () => {
  const s = createFakeServer([
    'Let me look.\n<tool_call>{"tool":"read_file","args":{"path":"src/app.ts"}}</tool_call>',
    "The greeting is hello.",
  ]);
  const rec = recorder();
  const { res, history } = await run(s, { mode: "chat", rec });
  assert.deepEqual(res, { steps: 2, finished: true, stoppedBy: "done" });
  assert.deepEqual(rec.log, ["assistant-start", "assistant-done", "tool:read_file", "result:read_file:true", "assistant-start", "assistant-done"]);
  assert.deepEqual(history.map((m) => m.role), ["user", "assistant", "user", "assistant"]);
  assert.match(history[1].content, /<tool_call>/, "the model must see its own tool call");
  assert.match(history[2].content, /<tool_result tool="read_file"[^>]*ok="true">[\s\S]*greeting = 'hello'/);
  assert.equal(rec.state.assistantText[1], "The greeting is hello.");
  assert.match(s.modelCalls[0].system, /MODE: CHAT/);
});

test("agent mode: approve -> file changes on disk, model gets confirmation", async () => {
  const s = createFakeServer([
    '<tool_call>{"tool":"read_file","args":{"path":"src/app.ts"}}</tool_call>',
    '<edit_file path="src/app.ts">\n<<<<<<< SEARCH\n\'hello\'\n=======\n\'hi there\'\n>>>>>>> REPLACE\n</edit_file>',
    "Done: changed the greeting.",
  ]);
  const rec = recorder(() => "approve");
  const { res, history } = await run(s, { rec });
  assert.equal(res.stoppedBy, "done");
  assert.equal(res.steps, 3);
  assert.equal(fs.readFileSync(path.join(s.proj, "src/app.ts"), "utf8"), "export const greeting = 'hi there';\n");
  assert.deepEqual(rec.log.filter((l) => /approval|applied/.test(l)), ["approval:edit_file", "applied:edit_file:true"]);
  assert.match(rec.state.approvals[0].diff, /-export const greeting = 'hello';\n\+export const greeting = 'hi there';/);
  assert.equal(rec.state.applied[0].undoable, true);
  assert.match(history.at(-2)!.content, /The change was applied/);
  assert.match(s.modelCalls[0].system, /MODE: AGENT/);
});

test("agent mode: rejecting leaves the file alone and tells the model", async () => {
  const s = createFakeServer([
    '<write_file path="new.txt">\nhello\n</write_file>',
    "Okay, I will not create it.",
  ]);
  const rec = recorder(() => "reject");
  const { res, history } = await run(s, { rec });
  assert.equal(res.stoppedBy, "done");
  assert.equal(fs.existsSync(path.join(s.proj, "new.txt")), false);
  assert.ok(rec.log.includes("rejected:write_file"));
  assert.match(history[2].content, /REJECTED/);
});

test("auto-approve applies edits without asking, but commands still need an explicit click", async () => {
  const s = createFakeServer([
    '<write_file path="auto.txt">\nauto\n</write_file>',
    '<run_command>echo hi</run_command>',
    "finished",
  ]);
  const wsId = await s.linkProject();
  await s.dispatch("POST", `/api/workspaces/${wsId}/settings`, { allowCommands: true });
  const rec = recorder(() => "reject");
  const history: ApiMessage[] = [];
  const res = await runAgentLoop({ userText: "go", history, mode: "agent", workspaceId: wsId, headers: {}, autoApprove: () => true, signal: new AbortController().signal, events: rec.events, fetchImpl: s.fetch });
  assert.equal(res.stoppedBy, "done");
  assert.equal(fs.readFileSync(path.join(s.proj, "auto.txt"), "utf8"), "auto\n");
  assert.deepEqual(rec.log.filter((l) => /approval|applied/.test(l)), ["applied:write_file:true", "approval:run_command", ]);
});

test("a malformed / cut-off tool block is reported back to the model, which then recovers", async () => {
  const s = createFakeServer([
    'Writing...\n<write_file path="big.ts">\nconst half =',
    '<write_file path="small.ts">\nconst ok = 1;\n</write_file>',
    "done",
  ]);
  const rec = recorder(() => "approve");
  const { res, history } = await run(s, { rec });
  assert.equal(res.stoppedBy, "done");
  assert.match(history[2].content, /tool="parse"[^>]*ok="false"[\s\S]*never closed/);
  assert.equal(fs.existsSync(path.join(s.proj, "big.ts")), false);
  assert.equal(fs.readFileSync(path.join(s.proj, "small.ts"), "utf8"), "const ok = 1;\n");
});

test("tool errors (secrets, bad edits) are returned to the model instead of crashing the loop", async () => {
  const s = createFakeServer([
    '<tool_call>{"tool":"read_file","args":{"path":".env"}}</tool_call>\n<edit_file path="src/app.ts">\n<<<<<<< SEARCH\nnot in file\n=======\nx\n>>>>>>> REPLACE\n</edit_file>',
    "I could not do that.",
  ]);
  fs.writeFileSync(path.join(s.proj, ".env"), "KEY=1");
  const rec = recorder();
  const { res, history } = await run(s, { rec });
  assert.equal(res.stoppedBy, "done");
  assert.deepEqual(rec.log.filter((l) => l.startsWith("result")), ["result:read_file:false", "result:edit_file:false"]);
  assert.match(history[2].content, /blocked[\s\S]*not found in src\/app\.ts/);
  assert.ok(!rec.log.some((l) => l.startsWith("approval")), "a failed proposal must not ask for approval");
});

test("step limit stops runaway loops", async () => {
  const s = createFakeServer(['<tool_call>{"tool":"list_dir","args":{}}</tool_call>']);
  const rec = recorder();
  const { res } = await run(s, { rec, maxSteps: 3 });
  assert.equal(res.stoppedBy, "step-limit");
  assert.equal(res.steps, 3);
  assert.match(rec.state.notices[0], /Stopped after 3 steps/);
});

test("abort while waiting for approval stops cleanly and changes nothing", async () => {
  const s = createFakeServer(['<write_file path="never.txt">\nx\n</write_file>', "unreachable"]);
  const ac = new AbortController();
  const rec = recorder(() => { ac.abort(); return "reject"; });
  const wsId = await s.linkProject();
  const res = await runAgentLoop({ userText: "go", history: [], mode: "agent", workspaceId: wsId, headers: {}, autoApprove: () => false, signal: ac.signal, events: rec.events, fetchImpl: s.fetch });
  assert.equal(res.stoppedBy, "abort");
  assert.equal(fs.existsSync(path.join(s.proj, "never.txt")), false);
});

test("provider errors surface with the real message", async () => {
  const s = createFakeServer(["__THROW__"]);
  const rec = recorder();
  const { res } = await run(s, { rec });
  assert.equal(res.stoppedBy, "error");
  assert.match(res.error!, /Invalid API key/);
});

test("no folder linked: chat still works and can read the software's own files", async () => {
  const s = createFakeServer(["Hello! Link a folder to begin."]);
  const rec = recorder();
  const history: ApiMessage[] = [];
  const res = await runAgentLoop({ userText: "hi", history, mode: "chat", workspaceId: null, headers: {}, autoApprove: () => false, signal: new AbortController().signal, events: rec.events, fetchImpl: s.fetch });
  assert.equal(res.stoppedBy, "done");
  assert.match(s.modelCalls[0].system, /No folder is linked/);
});

test("visibleStreamText hides tool blocks while streaming", () => {
  assert.deepEqual(visibleStreamText("Sure, reading it."), { visible: "Sure, reading it.", preparingAction: false });
  assert.deepEqual(visibleStreamText("Plan:\n<write_file path=\"a.ts\">\nconst x"), { visible: "Plan:", preparingAction: true });
  assert.deepEqual(visibleStreamText("ok\n```xml\n<tool_call>{"), { visible: "ok", preparingAction: true });
  assert.deepEqual(visibleStreamText("a < b and c > d"), { visible: "a < b and c > d", preparingAction: false });
});

test("extractStreamingWrite: partial, complete, fenced and multiple blocks", () => {
  assert.equal(extractStreamingWrite("no tools here"), null);
  assert.deepEqual(extractStreamingWrite('<write_file path="a.md">'), { path: "a.md", content: "", complete: false });
  assert.deepEqual(extractStreamingWrite('Sure:\n<write_file path="docs/a.md">\n# Title\n\nhal'), { path: "docs/a.md", content: "# Title\n\nhal", complete: false });
  assert.deepEqual(extractStreamingWrite('<write_file path="a.html">\n<h1>x</h1>\n</write_file>\nDone'), { path: "a.html", content: "<h1>x</h1>", complete: true });
  assert.deepEqual(extractStreamingWrite("<write_file path='a.md'>\n```markdown\n# T\n```\n</write_file>"), { path: "a.md", content: "# T", complete: true });
  const two = extractStreamingWrite('<write_file path="one.txt">\n1\n</write_file>\n<write_file path="two.md">\n# two');
  assert.equal(two!.path, "two.md");
  assert.equal(two!.complete, false);
  assert.equal(extractStreamingWrite("<write_file>\nx"), null, "no path attribute -> nothing to preview");
});

test("onDraft streams the growing file before any approval; the file is not written until approved", async () => {
  const doc = "# Plan\n\n- step one\n- step two\n\nSome closing text that makes the document long enough to stream in several chunks.";
  const s = createFakeServer([`I will write it.\n<write_file path="PLAN.md">\n${doc}\n</write_file>`, "done"]);
  const drafts: Array<{ content: string; complete: boolean }> = [];
  const rec = recorder(() => "reject");
  (rec.events as any).onDraft = (d: any) => drafts.push({ content: d.content, complete: d.complete });
  const { res } = await run(s, { rec });
  assert.equal(res.stoppedBy, "done");
  assert.ok(drafts.length >= 1);
  const final = drafts.at(-1)!;
  assert.equal(final.complete, true);
  assert.equal(final.content, doc);
  assert.ok(drafts.every((d) => doc.startsWith(d.content)), "every draft is a prefix of the final document");
  assert.equal(fs.existsSync(path.join(s.proj, "PLAN.md")), false, "drafting must never touch the disk");
});

test("continuing a saved conversation: userText=null, images pass through, extraBody is sent, raw replies and tool results are exposed", async () => {
  const s = createFakeServer([
    '<tool_call>{"tool":"read_file","args":{"path":"README.md"}}</tool_call>',
    "All good.",
  ]);
  const wsId = await s.linkProject();
  const history: ApiMessage[] = [
    { role: "user", content: "what is in the readme? see the picture", imageDataUrls: ["data:image/png;base64,AAAA"] },
  ];
  const raws: string[] = [];
  const toolResults: string[] = [];
  const rec = recorder();
  (rec.events as any).onAssistantDone = (i: any) => raws.push(i.raw);
  (rec.events as any).onToolResults = (t: string) => toolResults.push(t);
  const res = await runAgentLoop({
    userText: null, history, mode: "chat", workspaceId: wsId, headers: {}, autoApprove: () => false,
    signal: new AbortController().signal, events: rec.events, fetchImpl: s.fetch,
    extraBody: { providerConfig: { provider: "gemini" }, temperature: 0.2, workspaceId: "SHOULD-NOT-WIN", mode: "agent" },
  });
  assert.equal(res.stoppedBy, "done");
  assert.equal(history.filter((m) => m.role === "user" && m.content === "what is in the readme? see the picture").length, 1, "no duplicate user message");
  const step = s.calls.filter((c) => c.url === "/api/agent/step")[0].body;
  assert.equal(step.workspaceId, wsId, "extraBody cannot override the workspace");
  assert.equal(step.mode, "chat", "extraBody cannot escalate the mode");
  assert.equal(step.temperature, 0.2);
  assert.deepEqual(step.providerConfig, { provider: "gemini" });
  assert.deepEqual(step.messages[0].imageDataUrls, ["data:image/png;base64,AAAA"]);
  assert.equal(raws.length, 2);
  assert.match(raws[0], /<tool_call>/);
  assert.equal(toolResults.length, 1);
  assert.match(toolResults[0], /<tool_result tool="read_file"/);
});


test("needsContinuation: finished replies are left alone, stalled ones are nudged", () => {
  const none = () => new Set<string>();
  assert.equal(needsContinuation({ text: "Done. I changed the greeting in src/app.ts.", truncated: false }, "", none()), null);
  assert.equal(needsContinuation({ text: "Okay, I will not create it.", truncated: false }, "", none()), null);
  assert.equal(needsContinuation({ text: "Let me know if you want anything else.", truncated: false }, "", none()), null);
  assert.equal(needsContinuation({ text: "Should I also update the README?", truncated: false }, "", none()), null);
  assert.match(needsContinuation({ text: "I found the bug.\n\nNow I'll fix it in server.ts.", truncated: false }, "", none())!.message, /do it now/i);
  assert.match(needsContinuation({ text: "Plan:\n- [x] read\n- [ ] edit", truncated: false }, "", none())!.message, /do it now/i);
  assert.match(needsContinuation({ text: "partial", truncated: true }, "", none())!.message, /cut off/);
  const seen = none();
  assert.ok(needsContinuation({ text: "partial", truncated: true }, "", seen));
  assert.equal(needsContinuation({ text: "partial", truncated: true }, "", seen), null, "a truncation nudge is sent only once");
  // gave up after an error -> nudge once; but never after the user rejected a change
  const err = '<tool_result tool="read_file" args="x" ok="false">not found</tool_result>';
  assert.match(needsContinuation({ text: "Sorry, I could not find that file.", truncated: false }, err, none())!.message, /do not give up/i);
  assert.equal(needsContinuation({ text: "Sorry, I could not do that.", truncated: false }, "REJECTED " + err, none()), null);
  assert.equal(announcesUnfinishedAction("All done."), false);
  assert.equal(hasOpenChecklist("- [x] a\n- [x] b"), false);
});

test("agent mode keeps going on its own after announcing a step, then finishes", async () => {
  const s = createFakeServer([
    "I looked at the project. Now I'll update the greeting.",
    '<edit_file path="src/app.ts">\n<<<<<<< SEARCH\n\'hello\'\n=======\n\'hey\'\n>>>>>>> REPLACE\n</edit_file>',
    "Done: the greeting is now 'hey'.",
  ]);
  const rec = recorder(() => "approve");
  const { res, history } = await run(s, { rec });
  assert.equal(res.stoppedBy, "done");
  assert.equal(res.steps, 3);
  assert.equal(fs.readFileSync(path.join(s.proj, "src/app.ts"), "utf8"), "export const greeting = 'hey';\n");
  assert.ok(rec.state.notices.some((n) => /Continuing automatically/.test(n)));
  assert.match(history[1 + 1].content, /do it now/i);
});

test("chat mode never auto-continues", async () => {
  const s = createFakeServer(["Now I'll look at the file."]);
  const rec = recorder();
  const { res } = await run(s, { mode: "chat", rec });
  assert.deepEqual(res, { steps: 1, finished: true, stoppedBy: "done" });
});

test("nudges are capped so the agent can never loop forever on talk alone", async () => {
  const s = createFakeServer(["Now I'll do it."]);
  const rec = recorder();
  const { res } = await run(s, { rec, maxNudges: 2 });
  assert.equal(res.stoppedBy, "done");
  assert.equal(res.steps, 3);
});

test("repeating the same failing call gets a warning appended for the model", async () => {
  const call = '<tool_call>{"tool":"read_file","args":{"path":"nope.ts"}}</tool_call>';
  const s = createFakeServer([call, call, "I could not find it."]);
  const rec = recorder();
  const { history } = await run(s, { rec });
  assert.match(history[4].content, /exact call 2 times and it failed/);
});
