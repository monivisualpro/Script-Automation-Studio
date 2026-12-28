import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StudioHome, StudioSteps, PRESETS } from "../src/components/StudioSteps.tsx";
import fs from "node:fs";
const LANGUAGE_OPTIONS_TEXT = fs.readFileSync(new URL("../src/lib/studioData.ts", import.meta.url), "utf8");

const colors = { color: "#fff", border: "#333", accent: "#4F46E5" };

test("Home offers the presets; presets use values the Studio really has", () => {
  const html = renderToStaticMarkup(React.createElement(StudioHome, { ...colors, onStart() {}, onChat() {}, onModels() {} }));
  for (const p of PRESETS) {
    assert.ok(html.includes(p.name));
    assert.ok(LANGUAGE_OPTIONS_TEXT.includes(`id: "${p.language}"`), p.language);
    assert.ok(LANGUAGE_OPTIONS_TEXT.includes(`"${p.tone}"`), p.tone);
  }
  const nav = renderToStaticMarkup(React.createElement(StudioSteps, { ...colors, step: "script", onStep() {} }));
  assert.match(nav, /aria-current="step"[^>]*>2\. Script</);
});
