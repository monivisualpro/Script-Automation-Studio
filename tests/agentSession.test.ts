import test from "node:test";
import assert from "node:assert/strict";
import { toAgentHistory, toPlainChatMessages, isBubbleMessage, modelContent, type SessionMessageLike } from "../src/lib/agentSession.ts";

const msgs: SessionMessageLike[] = [
  { id: "1", role: "user", content: "fix the bug", imageDataUrls: ["data:image/png;base64,AA"] },
  { id: "2", role: "assistant", content: "Let me look.", rawContent: 'Let me look.\n<tool_call>{"tool":"read_file","args":{"path":"a.ts"}}</tool_call>' },
  { id: "3", role: "assistant", content: "", kind: "tool" } as any,
  { id: "4", role: "user", content: '<tool_result tool="read_file" ok="true">x</tool_result>', kind: "toolresult" },
  { id: "5", role: "assistant", content: "", kind: "hidden", rawContent: '<edit_file path="a.ts">...</edit_file>' },
  { id: "6", role: "assistant", content: "", kind: "change" } as any,
  { id: "7", role: "user", content: "<tool_result>applied</tool_result>", kind: "toolresult" },
  { id: "8", role: "assistant", content: "Done.", rawContent: "Done." },
  { id: "9", role: "assistant", content: "", kind: "notice" } as any,
];

test("agent history keeps raw replies and tool results, drops cards, keeps images", () => {
  const h = toAgentHistory(msgs);
  assert.deepEqual(h.map((m) => m.role), ["user", "assistant", "user", "assistant", "user", "assistant"]);
  assert.deepEqual(h[0].imageDataUrls, ["data:image/png;base64,AA"]);
  assert.match(h[1].content, /<tool_call>/, "the model must see its own tool calls, not the cleaned text");
  assert.match(h[2].content, /^<tool_result/);
  assert.match(h[3].content, /<edit_file/);
  assert.equal(h.at(-1)!.content, "Done.");
});

test("history alternates strictly user/assistant (required by Claude/Gemini)", () => {
  const h = toAgentHistory(msgs);
  h.forEach((m, i) => assert.equal(m.role, i % 2 === 0 ? "user" : "assistant", `index ${i}`));
});

test("plain chat gets only real text messages (no cards, no plumbing, no empty assistant turns)", () => {
  const plain = toPlainChatMessages(msgs);
  assert.deepEqual(plain.map((m) => m.id), ["1", "2", "8"]);
  assert.equal(toPlainChatMessages([{ id: "x", role: "user", content: "hi" }]).length, 1);
});

test("legacy sessions (no kind field) behave exactly as before", () => {
  const legacy: SessionMessageLike[] = [
    { id: "a", role: "user", content: "hello" },
    { id: "b", role: "assistant", content: "hi there" },
  ];
  assert.deepEqual(toPlainChatMessages(legacy), legacy);
  assert.deepEqual(toAgentHistory(legacy).map((m) => m.content), ["hello", "hi there"]);
  assert.ok(legacy.every(isBubbleMessage));
  assert.equal(isBubbleMessage({ kind: "tool" }), false);
});

test("an assistant message that is still empty is not sent", () => {
  assert.equal(toAgentHistory([{ id: "1", role: "user", content: "q" }, { id: "2", role: "assistant", content: "" }]).length, 1);
});

test("hidden link context is sent to the model but never changes the visible text", () => {
  const m: SessionMessageLike = { id: "1", role: "user", content: "summarise https://a.com/x", context: '<attached_link url="https://a.com/x">PAGE TEXT</attached_link>' };
  assert.equal(modelContent(m), 'summarise https://a.com/x\n\n<attached_link url="https://a.com/x">PAGE TEXT</attached_link>');
  assert.equal(modelContent({ content: "plain" }), "plain");
  const h = toAgentHistory([m]);
  assert.match(h[0].content, /PAGE TEXT/);
  assert.equal(m.content, "summarise https://a.com/x");
});
