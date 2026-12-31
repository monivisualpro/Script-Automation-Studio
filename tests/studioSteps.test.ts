import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StudioSteps } from "../src/components/StudioSteps.tsx";

test("Home shows everything; the four steps are offered and the current one is marked", () => {
  const nav = renderToStaticMarkup(React.createElement(StudioSteps, { color: "#fff", border: "#333", accent: "#4F46E5", step: "all", onStep() {} }));
  assert.match(nav, /aria-current="step"[^>]*>Home</);
  assert.ok(!nav.includes("Show all") && nav.includes("4. Publish"));
});
