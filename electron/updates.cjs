"use strict";
/**
 * Update check (manifest schema v1). Reads latest.json from two addresses and reports the newest approved version.
 * Ported from ImgSea's updates.cjs. It only reads and compares: nothing is downloaded or started here.
 */
const SOFTWARE_ID = "script-automation-studio"; // must match the slug in the admin panel
const SOURCES = [
  { name: "primary", url: `https://monivisualpro.web.app/updates/${SOFTWARE_ID}/latest.json` },
  { name: "live", url: `https://moni-r2-worker.tahsinirshad7370.workers.dev/updates/${SOFTWARE_ID}/latest.json` },
];
const MAX_BYTES = 128 * 1024;
const TIMEOUT_MS = 10000;
const UNREACHABLE = "Could not reach the update server";

/** https with a real host name: no credentials, no IP addresses. */
function isSafeHttps(value) {
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" || u.username || u.password) return false;
    const h = u.hostname;
    // the URL parser already turns forms like 2130706433 or 0x7f.1 into dotted IPv4
    return h.includes(".") && !h.startsWith("[") && !/^\d{1,3}(\.\d{1,3}){3}\.?$/.test(h);
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ strict SemVer 2.0 */
const NUM = "(0|[1-9]\\d{0,8})";
const ID = "(?:0|[1-9]\\d*|\\d*[A-Za-z-][0-9A-Za-z-]*)";
const SEMVER = new RegExp(`^${NUM}\\.${NUM}\\.${NUM}(?:-(${ID}(?:\\.${ID})*))?(?:\\+[0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*)?$`);

function parseVersion(v) {
  if (typeof v !== "string" || v.length > 80) return null;
  const m = SEMVER.exec(v.trim());
  return m ? { n: [Number(m[1]), Number(m[2]), Number(m[3])], pre: m[4] ? m[4].split(".") : [] } : null;
}

/** 1 if a is newer, -1 if older, 0 if equal. Both must be valid versions. */
function compareVersions(a, b) {
  const x = parseVersion(a);
  const y = parseVersion(b);
  if (!x || !y) throw new Error(`Not a version: ${!x ? a : b}`);
  for (let i = 0; i < 3; i++) if (x.n[i] !== y.n[i]) return x.n[i] > y.n[i] ? 1 : -1;
  if (!x.pre.length || !y.pre.length) return x.pre.length === y.pre.length ? 0 : x.pre.length ? -1 : 1;
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const p = x.pre[i];
    const q = y.pre[i];
    if (p === undefined) return -1;
    if (q === undefined) return 1;
    if (p === q) continue;
    const pn = /^\d+$/.test(p);
    const qn = /^\d+$/.test(q);
    if (pn && qn) return Number(p) > Number(q) ? 1 : -1;
    if (pn !== qn) return pn ? -1 : 1;
    return p > q ? 1 : -1;
  }
  return 0;
}

/* ------------------------------------------------------------------ manifest */
const OS_KEYS = { win32: "windows", darwin: "macos", linux: "linux" };

/** Plain text: HTML removed, control characters dropped, length capped. */
function plain(value, max) {
  return String(value ?? "")
    .slice(0, max * 4)
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<\/?[A-Za-z!][^>]*>/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, "")
    .trim()
    .slice(0, max);
}

function cleanAsset(a) {
  if (!a || typeof a !== "object" || !isSafeHttps(a.url)) return null;
  const sha256 = /^[a-f0-9]{64}$/i.test(String(a.sha256 || "")) ? String(a.sha256).toLowerCase() : "";
  const status = !sha256 ? "unavailable" : ["verified", "manual", "unavailable"].includes(a.checksumStatus) ? a.checksumStatus : "manual";
  const size = Number(a.sizeBytes);
  return {
    url: a.url,
    fileName: plain(a.fileName, 200),
    sizeBytes: Number.isSafeInteger(size) && size > 0 ? size : 0,
    arch: typeof a.arch === "string" ? plain(a.arch, 16).toLowerCase() : "",
    format: plain(a.format, 24),
    sha256,
    checksumStatus: status,
  };
}

/** variants[arch], then variants.universal, then the main entry if its arch matches or is unknown. */
function selectAsset(entry, arch) {
  if (!entry || typeof entry !== "object") return null;
  const variants = entry.variants && typeof entry.variants === "object" ? entry.variants : {};
  for (const key of [arch, "universal"]) {
    const found = Object.prototype.hasOwnProperty.call(variants, key) ? cleanAsset(variants[key]) : null;
    if (found) return found;
  }
  const main = cleanAsset(entry);
  return main && (!main.arch || main.arch === "unknown" || main.arch === "universal" || main.arch === arch) ? main : null;
}

/** Validates the text of a latest.json and keeps only what is safe to use. Throws on anything wrong. */
function parseManifest(text, platform, arch) {
  let d;
  try {
    d = JSON.parse(String(text).replace(/^\uFEFF/, ""));
  } catch {
    throw new Error("The update file is not valid JSON.");
  }
  if (!d || typeof d !== "object" || Array.isArray(d)) throw new Error("The update file has an unexpected shape.");
  // a deleted or withdrawn program: "no update", never an error, whatever else the file holds
  if (d.version === "0.0.0") return { version: "0.0.0", withdrawn: true, asset: null, notes: "", releasePage: "", releaseDate: "", prerelease: false };
  if (d.softwareId !== SOFTWARE_ID) throw new Error("The update file is for another program.");
  if (d.schemaVersion !== 1) throw new Error("The update file uses a format this app does not understand.");
  const parsed = parseVersion(d.version);
  if (!parsed) throw new Error("The update file has no valid version number.");
  const notes = Array.isArray(d.notes)
    ? d.notes.slice(0, 100).map((n) => plain(n, 300)).filter(Boolean).join("\n").slice(0, 8000)
    : plain(d.notes, 8000);
  const date = typeof d.releaseDate === "string" && /^\d{4}-\d{2}-\d{2}/.test(d.releaseDate) ? d.releaseDate.slice(0, 10) : "";
  return {
    version: d.version.trim(),
    withdrawn: false,
    prerelease: d.prerelease === true || parsed.pre.length > 0,
    releaseDate: date,
    notes,
    releasePage: isSafeHttps(d.releasePage) ? d.releasePage : "",
    asset: selectAsset(d.platforms?.[OS_KEYS[platform]], arch),
  };
}

/* ------------------------------------------------------------------ check */
/** Reads at most MAX_BYTES, so a huge answer is never held in memory. */
async function readCapped(res) {
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel().catch(() => {});
      throw new Error("The update file is too large.");
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function fetchManifest(source, { fetchFn, platform, arch, timeoutMs }) {
  const controller = new AbortController();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error("No answer in time."));
    }, timeoutMs);
  });
  const work = (async () => {
    const res = await fetchFn(source.url, {
      headers: { Accept: "application/json", "Cache-Control": "no-cache" },
      redirect: "error",
      signal: controller.signal,
    });
    if (res.status !== 200) throw new Error(`The server answered ${res.status}.`);
    return parseManifest(await readCapped(res), platform, arch);
  })();
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Asks both sources at once. Highest version wins; on a tie the primary. Never throws.
 * state: "available" | "up-to-date" | "conflict" | "error"
 */
async function checkForUpdate({ current, platform, arch, includePrerelease = false, fetchFn = fetch, timeoutMs = TIMEOUT_MS }) {
  if (!parseVersion(current)) return { state: "error", current, error: `This app has an invalid version number (${current}).` };
  const settled = await Promise.allSettled(SOURCES.map((s) => fetchManifest(s, { fetchFn, platform, arch, timeoutMs })));
  const good = [];
  const details = [];
  settled.forEach((r, i) => {
    if (r.status === "fulfilled") good.push({ source: SOURCES[i].name, m: r.value });
    else details.push(`${SOURCES[i].name}: ${r.reason?.message || "failed"}`);
  });
  if (!good.length) return { state: "error", current, error: UNREACHABLE, detail: details.join(" | ") };

  // the sort is stable, so equal versions keep the source order (primary first)
  good.sort((a, b) => compareVersions(b.m.version, a.m.version));
  const { source, m } = good[0];
  const base = { current, latest: m.version, source, releaseDate: m.releaseDate, notes: m.notes, releasePage: m.releasePage, asset: null };
  // pre-releases are only offered to people who already run a pre-release
  const wanted = !m.prerelease || includePrerelease || parseVersion(current).pre.length > 0;
  if (m.withdrawn || !wanted || compareVersions(m.version, current) <= 0) return { state: "up-to-date", ...base };

  const hashes = new Set(good.filter((g) => compareVersions(g.m.version, m.version) === 0 && g.m.asset?.sha256).map((g) => g.m.asset.sha256));
  if (hashes.size > 1) {
    return { state: "conflict", ...base, warning: "The two update servers list different installer checksums. Direct download is disabled; use the release page." };
  }
  return { state: "available", ...base, asset: m.asset };
}

module.exports = { SOFTWARE_ID, SOURCES, MAX_BYTES, UNREACHABLE, isSafeHttps, parseVersion, compareVersions, selectAsset, parseManifest, checkForUpdate };
