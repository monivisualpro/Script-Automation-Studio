#!/usr/bin/env node
/**
 * A tiny fake "local AI model" that speaks the OpenAI-compatible API, for smoke-testing Script Automation Studio
 * without a GPU or a real model.
 *
 *   node scripts/fake-llm.mjs            (listens on http://127.0.0.1:8081)
 *
 * In the app: Configure AI Provider -> Local Engine (custom URL) -> http://127.0.0.1:8081/v1 , any model name.
 * It streams words slowly (so you can watch the typing effect) and understands the app's scene and script requests.
 * Set FAKE_LLM_MODE=flaky to make it skip scenes and repeat paragraphs, to see the retry / failed-scene handling.
 */
import http from "node:http";

const PORT = Number(process.env.PORT || 8081);
const FLAKY = process.env.FAKE_LLM_MODE === "flaky";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let counter = 0;

function sceneJson(prompt) {
  const ids = [...prompt.matchAll(/SCENE (\d+) of \d+ - transcript part/g)].map((m) => Number(m[1]));
  const lines = Number((/(\d+) lines?/i.exec(prompt) || [])[1] || 6);
  const scenes = ids.map((id) => ({
    id,
    text: Array.from({ length: Math.min(lines, 15) }, (_, i) => `Line ${i + 1}: cinematic detail for scene ${id}, shot ${i + 1}, unique ${id * 100 + i}`).join("\n"),
  }));
  // flaky mode: drop every 4th scene of a multi-scene batch
  return JSON.stringify({ scenes: FLAKY && scenes.length > 1 ? scenes.filter((_, i) => i % 4 !== 3) : scenes });
}

function wordsFor(prompt) {
  const m = /about (\d+) words/.exec(prompt) || /EXACTLY (\d+) words/.exec(prompt);
  const n = m ? Math.min(Number(m[1]), 1500) : 120;
  const words = [];
  for (let i = 0; i < n; i++) words.push(`word${++counter}`);
  // sentences of 8 words, paragraphs of 5 sentences (like a real script)
  const sentences = [];
  for (let i = 0; i < words.length; i += 8) sentences.push(words.slice(i, i + 8).join(" ") + ".");
  const paragraphs = [];
  for (let i = 0; i < sentences.length; i += 5) paragraphs.push(sentences.slice(i, i + 5).join(" "));
  // flaky mode: the model loops and repeats its first paragraph at the end
  if (FLAKY && paragraphs.length > 1) paragraphs.push(paragraphs[0]);
  return paragraphs.join("\n\n");
}

function replyText(messages) {
  const prompt = messages.map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content))).join("\n");
  if (/Return ONLY a JSON object/i.test(prompt) && /SCENE \d+ of/.test(prompt)) return sceneJson(prompt);
  if (/VISUAL BIBLE in English/i.test(prompt)) return "Hero: a woman in a red coat. Setting: foggy harbour at dawn. Palette: teal and amber. Camera: handheld 35mm.";
  if (/short section titles/i.test(prompt)) return Array.from({ length: 12 }, (_, i) => `${i + 1}. Section title ${i + 1}`).join("\n");
  return wordsFor(prompt);
}

http
  .createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    let body = {};
    try { body = JSON.parse(Buffer.concat(chunks).toString() || "{}"); } catch {}
    if (req.url?.includes("/models")) {
      res.setHeader("content-type", "application/json");
      return res.end(JSON.stringify({ data: [{ id: "fake-llm", object: "model" }] }));
    }
    if (req.url === "/health") return res.end("ok");
    if (!req.url?.includes("/chat/completions")) { res.statusCode = 404; return res.end("{}"); }
    const text = replyText(body.messages || []);
    if (body.stream) {
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
      for (const piece of text.match(/\S+\s*|\s+/g) || []) {
        if (res.destroyed) return;
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: piece }, index: 0 }] })}\n\n`);
        await sleep(25);
      }
      res.write(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: "stop", index: 0 }] })}\n\n`);
      return res.end("data: [DONE]\n\n");
    }
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: text }, finish_reason: "stop", index: 0 }] }));
  })
  .listen(PORT, "127.0.0.1", () => console.log(`Fake LLM ready at http://127.0.0.1:${PORT}/v1  (mode: ${FLAKY ? "flaky" : "good"})`));
