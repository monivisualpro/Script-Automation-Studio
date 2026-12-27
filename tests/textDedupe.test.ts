import test from "node:test";
import assert from "node:assert/strict";
import { removeRepeatedContent, dedupeSentences, similarity, looksLooped, isHeadingLine } from "../server/textDedupe.ts";

const P1 = "Drinking enough water every day keeps your energy high and helps your brain focus on difficult work.";
const P2 = "Many people forget to drink water until they feel thirsty, but thirst is already a late signal from the body.";
const P3 = "A simple habit is to keep a bottle on your desk and finish it before lunch and again before dinner.";

test("keeps clean text untouched", () => {
  const text = [P1, P2, P3].join("\n\n");
  const r = removeRepeatedContent(text);
  assert.equal(r.changed, false);
  assert.equal(r.text, text);
});

test("removes an exact repeated paragraph", () => {
  const r = removeRepeatedContent([P1, P2, P1, P3, P2].join("\n\n"));
  assert.equal(r.removedParagraphs, 2);
  assert.equal(r.text, [P1, P2, P3].join("\n\n"));
});

test("removes a near-identical paragraph (small wording change)", () => {
  const near = P2.replace("Many people", "Lots of people");
  const r = removeRepeatedContent([P1, P2, near].join("\n\n"), 0.6);
  assert.equal(r.removedParagraphs, 1);
});

test("drops the heading of a removed repeated section", () => {
  const text = ["Section 1 – Hook", P1, "Section 2 – Body", P2, "Section 3 – Body again", P2, "Section 4 – Conclusion", P3].join("\n\n");
  const r = removeRepeatedContent(text);
  assert.ok(!r.text.includes("Section 3"));
  assert.ok(r.text.includes("Section 4 – Conclusion"));
  assert.equal(r.removedParagraphs, 1);
});

test("handles heading directly followed by body on the next line", () => {
  const text = `Section 1 – Hook\n${P1}\n\nSection 2 – Body\n${P1}\n\nSection 3 – Conclusion\n${P3}`;
  const r = removeRepeatedContent(text);
  assert.ok(!r.text.includes("Section 2"));
  assert.ok(r.text.includes(P3));
});

test("collapses repeated sentences inside a paragraph", () => {
  const para = `${P1} ${P2} ${P1} ${P2} ${P3}`;
  assert.equal(dedupeSentences(para), `${P1} ${P2} ${P3}`);
});

test("works for Urdu script", () => {
  const u1 = "پانی پینا صحت کے لیے بہت ضروری ہے اور اس سے جسم تروتازہ رہتا ہے۔";
  const u2 = "روزانہ کم از کم آٹھ گلاس پانی پینے کی عادت ڈالیں تاکہ آپ بیماریوں سے محفوظ رہیں۔";
  const r = removeRepeatedContent([u1, u2, u1, u2].join("\n\n"));
  assert.equal(r.text, [u1, u2].join("\n\n"));
});

test("numbered list items are not treated as headings", () => {
  const text = "1. Drink water\n\n2. Sleep early\n\n3. Walk daily";
  assert.equal(isHeadingLine("1. Drink water"), false);
  assert.equal(removeRepeatedContent(text).text, text);
});

test("similarity and loop detection", () => {
  assert.ok(similarity(P1, P1) === 1);
  assert.ok(similarity(P1, P3) < 0.2);
  const loop = Array(8).fill("the same long sentence keeps coming back again and again in this script").join(" ");
  assert.equal(looksLooped(loop), true);
  assert.equal(looksLooped([P1, P2, P3].join(" ")), false);
});
