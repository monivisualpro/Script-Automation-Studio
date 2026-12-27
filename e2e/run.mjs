#!/usr/bin/env node
/**
 * npm run e2e
 *
 * Starts a fake AI model and the REAL built app (dist/server.cjs) in a temporary folder, opens it in a real browser
 * with Playwright and clicks through the main flows. Your own settings, history, skills and keys are never touched.
 *
 * First time:   npm install   then   npm run e2e:install   (downloads the Chromium browser once, ~150 MB)
 * Options:      --headed        show the browser window
 *               --build         always run `npm run build` first (default: only when dist/ is missing)
 *               --url <addr>    test an app that is already running (it must use a fake/local AI model)
 *               --keep          keep the temporary folder and logs
 * Output:       e2e-report/ (screenshots of failures, summary.json, server and fake-model logs)
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runScenarios } from "./scenarios.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const urlArg = args.includes("--url") ? args[args.indexOf("--url") + 1] : null;
const reportDir = path.join(root, "e2e-report");
const children = [];
let tmpDir = null;

const C = { green: "\x1b[32m", red: "\x1b[31m", dim: "\x1b[2m", reset: "\x1b[0m" };
const log = (m) => console.log(m);

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

function run(cmd, cmdArgs, opts = {}) {
  return new Promise((resolve) => {
    const child = spawn(cmd, cmdArgs, { cwd: root, stdio: "inherit", shell: process.platform === "win32", ...opts });
    child.on("exit", (code) => resolve(code ?? 1));
    child.on("error", () => resolve(1));
  });
}

function start(name, cmd, cmdArgs, opts) {
  const logFile = path.join(reportDir, `${name}.log`);
  const out = fs.openSync(logFile, "w");
  const child = spawn(cmd, cmdArgs, { stdio: ["ignore", out, out], windowsHide: true, ...opts });
  child.logFile = logFile;
  child.name = name;
  child.exited = false;
  child.on("exit", () => (child.exited = true));
  children.push(child);
  return child;
}

async function waitForHttp(url, child, label, timeoutMs = 40000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (child && child.exited) throw new Error(`${label} stopped while starting. Last log lines:\n${tail(child.logFile)}`);
    try {
      const res = await fetch(url);
      if (res.status < 500) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`${label} did not answer at ${url} within ${timeoutMs / 1000}s.${child ? "\n" + tail(child.logFile) : ""}`);
}

function tail(file, lines = 25) {
  try {
    return fs.readFileSync(file, "utf8").trim().split(/\r?\n/).slice(-lines).join("\n");
  } catch {
    return "(no log)";
  }
}

function cleanup() {
  for (const c of children) {
    try {
      if (!c.exited) c.kill();
    } catch {
      // ignore
    }
  }
  if (tmpDir && !flag("--keep")) {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
}
process.on("SIGINT", () => {
  cleanup();
  process.exit(130);
});

async function main() {
  fs.rmSync(reportDir, { recursive: true, force: true });
  fs.mkdirSync(reportDir, { recursive: true });

  let chromium;
  try {
    ({ chromium } = await import("playwright"));
  } catch {
    log(`${C.red}Playwright is not installed.${C.reset} Run:  npm install   then   npm run e2e:install`);
    return 2;
  }

  let baseUrl = urlArg;
  let expectedScenes = 10; // the SCENES box default
  if (!baseUrl) {
    if (flag("--build") || !fs.existsSync(path.join(root, "dist", "server.cjs")) || !fs.existsSync(path.join(root, "dist", "index.html"))) {
      log("Building the app (npm run build)...");
      if ((await run("npm", ["run", "build"])) !== 0) {
        log(`${C.red}The build failed, so nothing could be tested.${C.reset}`);
        return 2;
      }
    }
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sas-e2e-"));
    const llmPort = await freePort();
    const appPort = await freePort();

    const llm = start("fake-llm", process.execPath, [path.join(root, "scripts", "fake-llm.mjs")], { cwd: root, env: { ...process.env, PORT: String(llmPort) } });
    await waitForHttp(`http://127.0.0.1:${llmPort}/health`, llm, "The fake AI model");

    const env = {
      ...process.env,
      PORT: String(appPort),
      HOST: "127.0.0.1",
      NODE_ENV: "production",
      AUTO_OPEN_BROWSER: "0",
      CI: "1",
      AI_PROVIDER: "local",
      LOCAL_LLM_URL: `http://127.0.0.1:${llmPort}/v1`,
      LOCAL_LLM_MODEL: "fake-llm",
      SECURE_KEYS: "off",
      GEMINI_API_KEY: "",
      OPENAI_API_KEY: "",
      ANTHROPIC_API_KEY: "",
    };
    const app = start("app-server", process.execPath, [path.join(root, "dist", "server.cjs")], { cwd: tmpDir, env });
    baseUrl = `http://127.0.0.1:${appPort}`;
    await waitForHttp(`${baseUrl}/api/system/mode`, app, "The app server");
    log(`${C.dim}app ${baseUrl}  |  fake AI model http://127.0.0.1:${llmPort}/v1  |  temp folder ${tmpDir}${C.reset}`);
  } else {
    log(`${C.dim}testing the already running app at ${baseUrl}${C.reset}`);
  }

  let browser;
  try {
    browser = await chromium.launch({ headless: !flag("--headed") });
  } catch (e) {
    log(`${C.red}Could not start the browser.${C.reset} Run:  npm run e2e:install\n${String(e.message).split("\n")[0]}`);
    return 2;
  }
  const context = await browser.newContext({ viewport: { width: 1500, height: 1000 }, acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);

  const results = [];
  let failed = false;
  const step = async (name, fn) => {
    if (failed) {
      results.push({ name, status: "skipped" });
      log(`${C.dim}-  ${name} (skipped)${C.reset}`);
      return;
    }
    const t0 = Date.now();
    try {
      await fn();
      results.push({ name, status: "passed", ms: Date.now() - t0 });
      log(`${C.green}ok${C.reset}  ${name} ${C.dim}(${((Date.now() - t0) / 1000).toFixed(1)}s)${C.reset}`);
    } catch (e) {
      failed = true;
      const shot = path.join(reportDir, `failed-${results.length + 1}.png`);
      await page.screenshot({ path: shot, fullPage: true }).catch(() => undefined);
      results.push({ name, status: "failed", error: String(e.message || e), screenshot: shot });
      log(`${C.red}FAIL${C.reset} ${name}\n     ${String(e.message || e).split("\n").join("\n     ")}\n     screenshot: ${shot}`);
    }
  };

  await runScenarios({ page, baseUrl, step, expectedScenes });
  await browser.close();

  const passed = results.filter((r) => r.status === "passed").length;
  fs.writeFileSync(path.join(reportDir, "summary.json"), JSON.stringify({ baseUrl, passed, total: results.length, results }, null, 2));
  log(failed ? `\n${C.red}${passed} of ${results.length} steps passed.${C.reset} See ${path.relative(root, reportDir)}/ (server and fake-model logs are there too).` : `\n${C.green}All ${results.length} steps passed.${C.reset}`);
  return failed ? 1 : 0;
}

main()
  .then((code) => {
    cleanup();
    process.exit(code);
  })
  .catch((e) => {
    console.error(`${C.red}e2e runner error:${C.reset} ${e.message}`);
    cleanup();
    process.exit(2);
  });
