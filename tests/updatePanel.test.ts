import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { UpdateCardView, UpdateSettingsView } from "../src/components/UpdatePanel.tsx";

const colors = { accent: "#f00", text: "#fff", muted: "#999", card: "#111", border: "#333" };
const api = {} as any;
const base: any = {
  current: "0.0.0", state: "available", autoDownload: true, download: { state: "idle" },
  update: { latest: "0.0.1", notes: "<img src=x>Fixes", releasePage: "https://github.com/o/r", asset: { sha256: "a", sizeBytes: 10485760 } },
};
const card = (extra: any = {}) => renderToStaticMarkup(React.createElement(UpdateCardView, { state: { ...base, ...extra }, api, colors }));

test("offer card: version, escaped notes, size, buttons", () => {
  const html = card();
  for (const text of ["Update available: 0.0.1", "10.0 MB", ">Download<", "Open release page", ">Later<"]) assert.ok(html.includes(text), text);
  assert.ok(!html.includes("<img"));
});

test("progress and ready cards", () => {
  assert.match(card({ download: { state: "downloading", version: "0.0.1", percent: 40 } }), /<progress[\s\S]*Downloading 40%[\s\S]*>Cancel</);
  const ready = card({ download: { state: "ready", version: "0.0.1" } });
  assert.match(ready, /Update ready[\s\S]*Install and restart[\s\S]*>Later</);
});

test("conflict has no Download; Later hides only its own card; nothing to show is nothing", () => {
  const conflict = card({ update: { latest: "0.0.1", warning: "disagree", releasePage: "https://github.com/o/r" } });
  assert.ok(!conflict.includes(">Download<") && conflict.includes("Open release page"));
  assert.equal(card({ laterVersion: "offer:0.0.1" }), "");
  assert.match(card({ laterVersion: "offer:0.0.1", download: { state: "ready", version: "0.0.1" } }), /Update ready/);
  assert.equal(card({ update: null }), "");
});

test("settings page", () => {
  const state = { ...base, state: "up-to-date", update: null, source: "live", lastCheckedAt: 1 };
  const html = renderToStaticMarkup(React.createElement(UpdateSettingsView, { state, api, colors }));
  for (const text of ["0.0.0", "Last checked", "Cloudflare", "Check for updates", "Download updates automatically", "You are up to date"]) assert.ok(html.includes(text), text);
});
