import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
// Every figure the video says or shows is read here, at run time, from production: the public JSON
// API (/api/study/results, /api/report/{mint}, /api/deep/{mint}) and the rendered /report and /method
// pages. Nothing numeric is typed into the script by hand. GET only, paced well under 30 requests/min.

export const PROD_BASE = "https://holder-xray.up.railway.app";
// Dress rehearsal (Addendum 11-dic (b) §A.4): VIDEO_DRY_RUN=1 reads a local rehearsal server and writes to
// video/out-dryrun/. Without it the run is the real video: production only, no dry-run data, no early "final".
export const DRY = process.env.VIDEO_DRY_RUN === "1";
export const BASE = process.env.VIDEO_BASE_URL || (DRY ? "http://127.0.0.1:3100" : PROD_BASE);
export const HERO_MINT = "sinp3FLUBfTbB95YbpErcaWMhseckaaP9Z2LYjxpump"; // UBF: synthetic base that collapsed after the scan
// Scene 3 is pinned to this daily snapshot (the one quoted in the published X thread), not to the latest one
// (Addendum 11-dic §1.1). The web keeps showing the latest figures.
export const HERO_ANCHOR_DAY = "2026-12-09";
export const REPO_URL = "https://github.com/nikifers85/holder-xray";
export const X_HANDLE = "@rmendezz__";
const MIN_GAP_MS = 2300; // ≤ 26 requests/min from this process

let lastAt = 0;
export const requestLog = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(path, kind = "json") {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const wait = lastAt + MIN_GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastAt = Date.now();
    requestLog.push({ at: new Date().toISOString(), path });
    const r = await fetch(BASE + path, { headers: { "user-agent": "holder-xray-demo-video" } });
    if (r.status === 404) return null;
    if (r.ok) return kind === "json" ? r.json() : r.text();
    if (attempt === 3) throw new Error(`${path}: HTTP ${r.status}`);
    await sleep(5000 * attempt); // 502 / 429: back off
  }
}

// ---------- page text (server-rendered HTML → plain text with " | " between table cells) ----------
function htmlText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, "")
    .replace(/<style[\s\S]*?<\/style>/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(td|th)[^>]*>/g, " | ")
    .replace(/<(br|p|tr|li|h\d|div|section|summary|caption)[^>]*>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&nbsp;/g, " ")
    .split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
}
const cells = (line) => line.split("|").map((c) => c.trim()).filter((c, i) => i > 0 || c);

const frac = (s) => { const m = /^(\d+)\s*\/\s*(\d+)$/.exec(s || ""); return m ? { k: +m[1], n: +m[2] } : null; };
const pnum = (s) => { const m = /([<≤]?)\s*(\d*\.\d+|\d+)/.exec(s || ""); return m && !/after/.test(s) ? { lt: !!m[1], v: +m[2], text: s } : null; };

function reportPage(lines) {
  const out = { source: `${BASE}/report (rendered page)` };
  const head = lines.map((l) => /In (\d+) of (\d+) scanned tokens, one entity controls (\d+) or more of the (\d+) largest/.exec(l)).find(Boolean);
  out.syntheticV12 = head ? { n: +head[1], of: +head[2], minWallets: +head[3], top: +head[4] } : null;
  const v1 = lines.map((l) => /Registered engine v1: (\d+) of (\d+)/.exec(l)).find(Boolean);
  out.syntheticV1Page = v1 ? { n: +v1[1], of: +v1[2] } : null;
  // E1 / E4 tables are no longer scraped: they come from /api/study/results (exploratory.e1 / .e4).
  // Exploratory tests: Test | p (two-sided) | p (Holm)
  out.exploratoryTests = {};
  for (const l of lines) {
    const m = /^\|\s*(E\d[ab]) · ([^|]+)\|([^|]*)\|([^|]*)/.exec(l);
    if (m) out.exploratoryTests[m[1]] = { label: m[2].trim(), p: pnum(m[3].trim()), pHolm: pnum(m[4].trim()) };
  }
  return out;
}

function methodPage(lines) {
  // Precision table row: | S1 through relays | 0.95 | 0.99 | 30/30
  const row = (label) => {
    const l = lines.find((x) => x.startsWith(`| ${label} |`));
    if (!l) return null;
    const c = cells(l);
    return frac(c.at(-1));
  };
  const text = lines.join("\n");
  const pick = (re) => { const m = re.exec(text); return m ? frac(m[1]) : null; };
  return {
    source: `${BASE}/method (rendered page)`,
    s1Relays: row("S1 through relays") ?? pick(/same first funder through relays, (\d+\/\d+)/),
    s1Direct: pick(/new wallets within 24 h, (\d+\/\d+)/),
    s2Direct: pick(/direct transfer (\d+\/\d+)/),
    s2Common: pick(/common sender (\d+\/\d+)/),
    s3: pick(/launch-block buyers (\d+\/\d+)/),
    twoSignal: pick(/their own audit gave (\d+\/\d+)/),
  };
}

// ---------- study fields of /api/study/results (all null-safe: missing → null, never a guess) ----------
const num = (x) => (typeof x === "number" && Number.isFinite(x) ? x : null);
/** Exploratory groups (exploratory.e1 / .e4): [{ label, n, range, d: { 1|3|5|7: { k: deaths, n: known } | null } }]. */
function exploratoryGroups(x) {
  const arr = Array.isArray(x) ? x : Array.isArray(x?.groups) ? x.groups : null;
  if (!arr) return null;
  return arr.map((g) => ({
    label: g.label ?? null, n: num(g.n), range: Array.isArray(g.valueRange) ? g.valueRange : null,
    d: Object.fromEntries([1, 3, 5, 7].map((h) => {
      const c = g[`d${h}`];
      return [h, c && num(c.deaths) !== null && num(c.known) ? { k: c.deaths, n: c.known } : null];
    })),
  }));
}
/** H1 groups of a horizon (ties never split): [{ label, n, lo, hi, k: deaths, kn: deathN, medianReturn }]. */
function h1Groups(hz) {
  if (!Array.isArray(hz?.groups)) return null;
  return hz.groups.map((g) => ({
    label: g.label ?? null, n: num(g.n), lo: num(g.valueRange?.[0]), hi: num(g.valueRange?.[1]),
    k: num(g.deaths), kn: num(g.deathN), medianReturn: num(g.medianReturn?.median ?? g.medianReturn),
  }));
}
function registeredTests(r) {
  if (!Array.isArray(r)) return null;
  return r.map((t) => ({ id: t.id, label: t.label ?? null, p: num(t.p), pHolm: num(t.pHolm), significant: typeof t.significant === "boolean" ? t.significant : null }));
}

// ---------- token facts from /api/report/{mint} ----------
function tokenFacts(rep) {
  const r = rep.report;
  const e1 = [...rep.entities].sort((a, b) => b.members.length - a.members.length)[0] ?? null;
  const by = new Map(r.holders.map((h) => [h.address, h]));
  let funding = null;
  if (e1) {
    const fs = e1.members.map((a) => by.get(a)?.funding).filter(Boolean);
    const ts = fs.map((f) => f.ts).filter((t) => typeof t === "number").sort((a, b) => a - b);
    const relayed = fs.filter((f) => (f.hops?.length ?? 0) > 1);
    funding = {
      withFunding: fs.length,
      withTs: ts.length,
      spreadSec: ts.length ? ts.at(-1) - ts[0] : null,
      roots: new Set(fs.map((f) => f.root)).size,
      viaRelays: relayed.length,
      distinctRelays: new Set(relayed.map((f) => f.hops[0])).size,
    };
  }
  const arr = e1 ? rep.arrivals?.[e1.id] ?? null : null;
  const since = rep.since?.now ? rep.since : null;
  const sinceE1 = since && e1 ? since.entities.find((x) => x.id === e1.id) ?? null : null;
  return {
    mint: r.mint,
    symbol: r.token.symbol,
    scannedAt: r.generatedAt,
    holders: r.market.holderCount,
    cgTop10: r.market.cgTop10Pct,
    fdv: r.market.fdvUsd,
    liquidity: r.market.liquidityUsd,
    synthetic: rep.axis.synthetic,
    largestEntityWallets: rep.axis.largestEntityWallets,
    personWallets: rep.axis.personWallets,
    independentAtMost: rep.axis.independentAtMost,
    e1: e1 ? { id: e1.id, wallets: e1.members.length, signals: e1.signals, pct: e1.pct ?? null } : null,
    funding,
    arrivals: arr,
    since: since && {
      scanAt: since.scan.at, nowAt: since.now.at,
      fdvScan: since.scan.fdvUsd, fdvNow: since.now.fdvUsd,
      holdersScan: since.scan.holderCount, holdersNow: since.now.holderCount,
      liquidityNow: since.now.liquidityUsd ?? null,
      e1: sinceE1,
    },
    view: rep.view?.view ?? null,
  };
}

function deepFacts(d) {
  const e = d?.result?.status === "done" ? d.result.estimate : null;
  if (!e) return null;
  return {
    lo: e.lo, hi: e.hi, share: e.share,
    tailHolders: d.result.tailHolders, holdersOnChain: d.result.holdersOnChain,
    sampled: d.result.sampled, traced: d.result.traced, ranAt: d.result.startedAt,
    collapsed: !!d.context?.collapsed,
  };
}

/** Scene 3b (Addendum 11-dic §1.2): the first token the home page's "Still live" row showed that later lost
 *  ≥ 90% of the valuation it had on the day it was first shown. Figures from /api/still-live (the row's own rule
 *  replayed on the daily snapshots), /api/snapshots (daily CoinGecko snapshots), the baseline report and the
 *  token page's own price chart data (/api/chart). */
/** Scene 3b is pinned to this daily snapshot, like UBF's anchor (Addendum 11-dic (c) §1.2). */
export const CASE2_ANCHOR_DAY = "2026-12-12"; // Addendum 12-dic (b) §3.1: USOV kept falling; the scene is pinned to the 12 Dec snapshot
async function secondCase(still) {
  const span = (still?.spans ?? []).find((s) => s.mint !== still.current && s.fdvShown && s.fdvNow !== null && s.fdvNow <= 0.1 * s.fdvShown);
  if (!span) return null;
  const snaps = (await get(`/api/snapshots/${span.mint}`))?.snapshots ?? [];
  const rep = await get(`/api/report/${span.mint}?view=baseline`);
  const chart = await get(`/api/chart/${span.mint}`);
  const shownSnap = snaps.find((s) => s.day === span.from) ?? null;
  const drop = snaps.find((s) => s.day === CASE2_ANCHOR_DAY && s.day > span.from && s.fdvUsd !== null && s.fdvUsd <= 0.1 * span.fdvShown) ?? null;
  if (!drop) throw new Error(`second case: no ${CASE2_ANCHOR_DAY} snapshot at <= 10% of the FDV shown: scene 3b is pinned to it`);
  const dayMs = (d) => Date.parse(`${d}T00:00:00Z`);
  // The row went live with deploy b4b2126 on its first day (rowLiveSince); later days start at their snapshot.
  const shownAt = still.rowLiveSince && span.from === still.rowLiveSince.slice(0, 10) ? Date.parse(still.rowLiveSince) : shownSnap?.at ?? dayMs(span.from);
  return {
    mint: span.mint, symbol: span.symbol,
    scannedAt: rep?.report?.generatedAt ?? null, fdvScan: rep?.report?.market?.fdvUsd ?? null,
    shownDay: span.from, shownTo: span.to,
    shownAt,
    fdvShown: span.fdvShown,
    // hours: from the moment the home page showed it to the anchor snapshot (12-dic (b) §3.2), read from the data
    drop: drop && { day: drop.day, at: drop.at, fdv: drop.fdvUsd, liquidity: drop.liquidityUsd ?? null, holders: drop.holderCount ?? null, hours: Math.round((drop.at - shownAt) / 3_600_000), days: Math.round((dayMs(drop.day) - dayMs(span.from)) / 86400_000), pct: Math.round((1 - drop.fdvUsd / span.fdvShown) * 100) },
    snapshots: snaps.map((s) => ({ day: s.day, at: s.at, fdv: s.fdvUsd })),
    // the line ends at the anchor snapshot, where its label sits
    price: Array.isArray(chart?.price) ? chart.price.filter((p) => p[0] <= drop.at) : null,
    since: rep?.since?.now ? { scanAt: rep.since.scan.at, nowAt: rep.since.now.at } : null,
  };
}

/** The live token of scene 4: among cohort rows that are synthetic (registered flag) and not dead at the
 *  latest ready horizon, the one whose product report is still synthetic and has the most liquidity in the
 *  newest CoinGecko snapshot (since.now, else the scan's own market). Only cached reports are read. */
async function pickLive(results, latestH) {
  const key = `d${latestH}`;
  const cands = results.rows.filter((x) => x.group === "cohort" && x.synthetic && x.scanned !== false && x.dead?.[key] === false);
  const seen = [];
  for (const c of cands) {
    const rep = await get(`/api/report/${c.mint}?view=baseline`);
    if (!rep?.axis?.synthetic) { seen.push({ mint: c.mint, symbol: c.symbol, skipped: rep ? "not synthetic in the product engine" : "no cached report" }); continue; }
    const liq = rep.since?.now?.liquidityUsd ?? rep.report.market.liquidityUsd ?? null;
    seen.push({ mint: c.mint, symbol: c.symbol, liquidityUsd: liq, at: rep.since?.now?.at ?? rep.report.generatedAt, rep });
  }
  const ok = seen.filter((s) => s.rep && typeof s.liquidityUsd === "number").sort((a, b) => b.liquidityUsd - a.liquidityUsd);
  return { best: ok[0] ?? null, candidates: seen.map(({ rep, ...s }) => s) };
}

/** CoinGecko endpoint templates the code calls (Addendum 11-dic (c) §1.4): path literals in src/lib, ids → {x}. */
export function cgEndpointsInCode() {
  const dir = join(ROOT_DIR, "src", "lib");
  const set = new Set();
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".ts"))) {
    const src = readFileSync(join(dir, f), "utf8").replace(/\$\{NET\}/g, "/onchain/networks/solana");
    for (const m of src.matchAll(/[`"](\/(?:onchain|coins)\/[^`"?]*)/g)) if (m[1] !== "/onchain/networks/solana") set.add(m[1].replace(/\$\{[^}]*\}/g, "{x}"));
  }
  return [...set].sort();
}

export async function loadFacts() {
  if (!DRY && BASE !== PROD_BASE) throw new Error(`FAIL: the real video reads only ${PROD_BASE} (got ${BASE}); a rehearsal needs VIDEO_DRY_RUN=1`);
  const results = await get("/api/study/results");
  if (!DRY && results.dryRun) throw new Error("FAIL: the API says dryRun: true; the real video never uses rehearsal data");
  if (DRY && !results.dryRun) throw new Error("FAIL: VIDEO_DRY_RUN=1 but the server is not a dry-run server (dryRun is not true)");
  const due7Real = Date.parse(results.t0) + 7 * 86400_000 + 3600_000;
  if (!DRY && results.horizons.some((h) => h.h === 7 && h.ready) && Date.now() < due7Real) throw new Error("FAIL: 7-day results reported before they are due (real clock): refusing");
  const ready = results.horizons.filter((h) => h.ready).map((h) => h.h);
  const latestH = ready.length ? Math.max(...ready) : null;
  const hero = await get(`/api/report/${HERO_MINT}?view=baseline`);
  if (!hero) throw new Error("hero token has no cached report: refusing to open /t/ (it would start a scan)");
  const heroSnaps = (await get(`/api/snapshots/${HERO_MINT}`))?.snapshots ?? [];
  const anchor = heroSnaps.find((s) => s.day === HERO_ANCHOR_DAY);
  if (!anchor) throw new Error(`hero snapshot of ${HERO_ANCHOR_DAY} not found: scene 3 is pinned to it`);
  const still = await get("/api/still-live");
  const case2 = await secondCase(still);
  const reportLines = htmlText(await get("/report", "text"));
  const methodLines = htmlText(await get("/method", "text"));
  // Scene 4 shows the token the home page's "Still live" row shows now (same rule); the older pick is the fallback.
  const liveRep = still?.current ? await get(`/api/report/${still.current}?view=baseline`) : null;
  // No token meets the row's rule today (11-dic (c) §1.5): the home page shows only the history, and scene 4 shows
  // the last token the row showed, told in the past tense.
  const lastSpan = !still?.current ? (still?.spans ?? []).at(-1) ?? null : null;
  const lastRep = lastSpan ? await get(`/api/report/${lastSpan.mint}?view=baseline`) : null;
  const live = liveRep?.axis?.synthetic
    ? { best: { mint: still.current, rep: liveRep }, candidates: [{ mint: still.current, symbol: liveRep.report.token.symbol, rule: "home page Still live row" }] }
    : lastRep
      ? { best: { mint: lastSpan.mint, rep: lastRep, past: true }, candidates: [{ mint: lastSpan.mint, symbol: lastSpan.symbol, rule: `last token the Still live row showed (${lastSpan.from}–${lastSpan.to}); none meets the rule now` }] }
      : latestH ? await pickLive(results, latestH) : { best: null, candidates: [] };
  const liveDeep = live.best ? await get(`/api/deep/${live.best.mint}`) : null; // GET only; never POST

  const hz = (h) => results.horizons.find((x) => x.h === h);
  const study = {
    t0: Date.parse(results.t0),
    cohort: results.n.cohort,
    controlN: results.n.control,
    scanned: results.n.scanned,
    syntheticV1: results.headline.synthetic,
    engine: results.engine,
    ready,
    latestH,
    final: ready.includes(7),
    due7: Date.parse(results.t0) + 7 * 86400_000 + 3600_000, // the 7-day outcome is read at T0 + 7 d + 1 h (11:53 UTC)
    // Rank quintiles are not used any more (they split a 115-token tie); H1 uses the tie-respecting groups.
    groups: latestH ? h1Groups(hz(latestH)) : null,
    groupsAt: Object.fromEntries(ready.map((h) => [h, h1Groups(hz(h))])),
    // H3 (registered engine v1): synthetic holder base vs the rest
    // medianReturn: the H3 groups' median return since T0 at the same horizon (12-dic (d) §2), as /api/study/results gives it
    syntheticSplit: latestH ? (hz(latestH).synthetic ?? []).map((s) => ({ synthetic: s.synthetic, deaths: s.deaths, n: s.deathN, medianReturn: s.medianReturn?.median ?? null })) : [],
    e1: exploratoryGroups(results.exploratory?.e1),
    e4: exploratoryGroups(results.exploratory?.e4),
    registered: registeredTests(results.registered),
    registeredSummary: typeof results.registeredSummary === "string" && results.registeredSummary.trim() ? results.registeredSummary.trim() : null,
    control: latestH ? { deaths: hz(latestH).control.deaths, n: hz(latestH).control.n } : null,
    tests: results.tests,
    h3: results.h3,
    hypotheses: ["H1", "H2", "H3"].filter((h) => (h === "H1" ? results.tests.h1Spearman : h === "H2" ? results.tests.h2MannWhitney : results.h3)),
  };
  const facts = {
    base: BASE,
    cgEndpoints: cgEndpointsInCode(),
    dryRun: !!results.dryRun,
    dryRunSourceHorizon: results.dryRunSourceHorizon ?? null,
    deathDefinition: (reportLines.join(" ").match(/Death = [^.]*\./) ?? [null])[0],
    generatedAt: new Date().toISOString(),
    hero: { ...tokenFacts(hero), anchor: { day: anchor.day, at: anchor.at, fdv: anchor.fdvUsd, holders: anchor.holderCount } },
    case2,
    live: live.best ? { ...tokenFacts(live.best.rep), past: !!live.best.past } : null,
    liveDeep: deepFacts(liveDeep),
    liveCandidates: live.candidates,
    study,
    report: reportPage(reportLines),
    method: methodPage(methodLines),
    attribution: results.attribution?.text || "Data by Coingecko API",
    repo: REPO_URL,
    handle: X_HANDLE,
  };
  facts.sources = {
    results: `${BASE}/api/study/results`,
    hero: `${BASE}/api/report/${HERO_MINT}?view=baseline`,
    heroAnchor: `${BASE}/api/snapshots/${HERO_MINT} (day ${HERO_ANCHOR_DAY})`,
    case2: case2 ? `${BASE}/api/still-live, ${BASE}/api/snapshots/${case2.mint}, ${BASE}/api/chart/${case2.mint}` : null,
    live: live.best ? `${BASE}/api/report/${live.best.mint}?view=baseline` : null,
    liveDeep: live.best ? `${BASE}/api/deep/${live.best.mint}` : null,
    report: facts.report.source,
    method: facts.method.source,
  };
  facts.requests = [...requestLog];
  return facts;
}
