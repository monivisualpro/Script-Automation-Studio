/**
 * End-to-end scenarios. They drive the real built app in a real browser (Playwright) while the app talks to a fake
 * AI model, so no API key, GPU or internet is needed. Each step is small and prints a clear pass / fail line.
 */
import fs from "node:fs";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Waits until the page text stops changing for `quietMs` (the typing effect has finished). */
async function waitUntilTextSettles(page, { quietMs = 1500, timeoutMs = 90000 } = {}) {
  const started = Date.now();
  let last = -1;
  let stableSince = Date.now();
  while (Date.now() - started < timeoutMs) {
    const len = await page.evaluate(() => document.body.innerText.length);
    if (len !== last) {
      last = len;
      stableSince = Date.now();
    } else if (Date.now() - stableSince >= quietMs) return;
    await sleep(250);
  }
  throw new Error("The page kept changing for too long (typing never finished?).");
}

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

export async function runScenarios({ page, baseUrl, step, expectedScenes }) {
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(String(e)));

  const api = async (method, url, data) => {
    const res = await page.request.fetch(baseUrl + url, { method, data, headers: { "content-type": "application/json" } });
    let body = null;
    try {
      body = await res.json();
    } catch {
      // not JSON
    }
    return { status: res.status(), body };
  };

  await step("app opens and shows the Studio (no setup wizard when a provider is configured)", async () => {
    await page.goto(baseUrl);
    await page.getByRole("button", { name: "Show all" }).click(); // the Studio opens on Home
    await page.getByText("GENERATE SCRIPT", { exact: false }).first().waitFor({ timeout: 30000 });
    assert((await page.getByText("Quick setup").count()) === 0, "the setup wizard opened although a provider is configured");
    assert((await page.getByRole("button", { name: /history of saved scripts/i }).count()) === 1, "History button is missing");
  });

  await step("niche picker: open, search, choose", async () => {
    await page.locator('button:has-text("None (Auto by Topic)")').first().click();
    await page.locator('input[placeholder^="Search domain"]').first().fill("health");
    await page.locator('button:has-text("Health")').first().click();
    await page.getByText("Health", { exact: false }).first().waitFor({ timeout: 5000 });
  });

  let scriptText = "";
  await step("script: Ctrl+Enter streams, types out, and ends with the model's words", async () => {
    const box = page.locator('textarea[placeholder^="Provide your script"]');
    await box.fill("My raw notes about healthy sleep habits for adults.");
    await box.press("Control+Enter");
    await page.waitForFunction(() => /word\d+/.test(document.body.innerText), null, { timeout: 60000 });
    await waitUntilTextSettles(page);
    const text = await page.evaluate(() => document.body.innerText);
    const count = (text.match(/word\d+/g) || []).length;
    assert(count >= 100, `expected a long fake script, found only ${count} words`);
    scriptText = text;
  });

  await step("history: the finished script was saved automatically", async () => {
    await sleep(800);
    const { status, body } = await api("GET", "/api/history");
    assert(status === 200, `GET /api/history returned ${status}`);
    assert(body.items.length === 1 && body.items[0].type === "script", `expected 1 script in history, got ${JSON.stringify(body.items.map((i) => i.type))}`);
  });

  await step("history: Open puts the saved script back into the Studio", async () => {
    const box = page.locator('textarea[placeholder^="Provide your script"]');
    await box.fill("SOMETHING ELSE");
    await page.getByRole("button", { name: /history of saved scripts/i }).click();
    await page.getByRole("dialog").waitFor();
    await page.getByRole("button", { name: "Open", exact: true }).first().click();
    await sleep(500);
    assert((await box.inputValue()).startsWith("My raw notes"), "the raw script was not restored");
    assert(/word\d+/.test(await page.evaluate(() => document.body.innerText)), "the generated script was not restored");
  });

  await step(`storyboard: Ctrl+Enter writes ${expectedScenes} scenes with the batched generator`, async () => {
    const transcript = page.locator('textarea[placeholder^="Paste complete raw transcript"]');
    await transcript.fill("A fox crosses a frozen lake at dawn. It stops and listens. Far away a bell rings. The fox runs into the pine forest.");
    await transcript.press("Control+Enter");
    await page.getByText(new RegExp(`^SCENE ${expectedScenes}$`)).first().waitFor({ timeout: 120000 });
    await waitUntilTextSettles(page);
    const cards = await page.getByText(/^SCENE \d+$/).count();
    assert(cards === expectedScenes, `expected ${expectedScenes} scene cards, found ${cards}`);
  });

  await step("storyboard: SRT export downloads a valid timeline", async () => {
    const [download] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), page.getByRole("button", { name: "Download SRT" }).click()]);
    assert(download.suggestedFilename().endsWith(".srt"), `unexpected file name ${download.suggestedFilename()}`);
    const content = fs.readFileSync(await download.path(), "utf8");
    assert(/^1\n00:00:00,000 --> 00:00:\d\d,000\nScene 1: /.test(content), `SRT does not look right:\n${content.slice(0, 200)}`);
  });

  await step("history: the storyboard was saved too", async () => {
    await sleep(800);
    const { body } = await api("GET", "/api/history");
    const types = body.items.map((i) => i.type).sort();
    assert(JSON.stringify(types) === JSON.stringify(["script", "storyboard"]), `history holds ${JSON.stringify(types)}`);
  });

  await step("skills: upload, list, switch off, delete (real server routes)", async () => {
    const md = "---\nname: e2e-skill\ndescription: Created by the end-to-end test\n---\nBody";
    const up = await api("POST", "/api/skills/upload", { fileName: "e2e-skill.md", dataBase64: Buffer.from(md).toString("base64") });
    assert(up.status === 200 && up.body.installed[0].name === "e2e-skill", `upload failed: ${JSON.stringify(up.body).slice(0, 200)}`);
    const off = await api("POST", "/api/skills/toggle", { id: "e2e-skill", enabled: false });
    assert(off.body.skills.find((s) => s.id === "e2e-skill").enabled === false, "skill was not switched off");
    const del = await api("POST", "/api/skills/remove", { id: "e2e-skill" });
    assert(!del.body.skills.some((s) => s.id === "e2e-skill"), "skill was not deleted");
  });

  await step("key protection status route answers", async () => {
    const { status, body } = await api("GET", "/api/user/key-protection");
    assert(status === 200 && typeof body.available === "boolean", "key-protection status is missing");
  });

  await step("no JavaScript errors happened in the page", async () => {
    assert(pageErrors.length === 0, `page errors:\n${pageErrors.join("\n")}`);
  });
}
