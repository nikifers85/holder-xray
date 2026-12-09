// Every figure the subtitles show is read here, at run time, from production JSON, the rendered
// /report page, or the committed audit docs. Nothing numeric is typed into the subtitles by hand.
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const BASE = process.env.VIDEO_BASE_URL || "https://holder-xray.up.railway.app";
export const HERO_MINT = "sinp3FLUBfTbB95YbpErcaWMhseckaaP9Z2LYjxpump"; // synthetic base, collapsed after the scan
export const EXAMPLE_WALLET = "27HFmP7ccLadGswvQfvea4o3juLw75cPF4V6jWpHM3MX"; // same as BagsView's "Try an example wallet"
export const LIVE_MINT = "FBZjKfyDuWRBHqfq93w3WmCAvJGJCkPnueQ8Vtgppump"; // USOV, walkthrough token

async function getJson(path) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const r = await fetch(BASE + path, { headers: { "user-agent": "holder-xray-demo-video" } });
    if (r.status === 404) return null;
    if (r.ok) return r.json();
    if (attempt === 3) throw new Error(`${path}: HTTP ${r.status}`);
    await new Promise((res) => setTimeout(res, 4000 * attempt)); // 502 / 429: back off, keep volume low
  }
}

// ---------- formatting ----------
export const int = (n) => Math.round(n).toLocaleString("en-US");
export function usdShort(n) {
  if (n === null || n === undefined) return "n/a";
  if (n >= 1e9) return `$${(n / 1e9).toFixed(n >= 1e10 ? 0 : 1)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M`;
  if (n >= 1e4) return `$${Math.round(n / 1e3)}K`;
  return `$${int(n)}`;
}
const pv = (p) => (p === null || p === undefined ? "n/a" : p < 0.001 ? "< 0.001" : p.toFixed(3));
const dayMonth = (ms) => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

// ---------- token facts ----------
function tokenFacts(rep) {
  const r = rep.report;
  const e1 = [...rep.entities].sort((a, b) => b.members.length - a.members.length)[0] ?? null;
  const by = new Map(r.holders.map((h) => [h.address, h]));
  let funding = null;
  if (e1) {
    const fs = e1.members.map((a) => by.get(a)?.funding).filter(Boolean);
    const ts = fs.map((f) => f.ts).filter((t) => typeof t === "number").sort((a, b) => a - b);
    const roots = new Set(fs.map((f) => f.root));
    funding = {
      withTs: ts.length,
      spreadSec: ts.length ? ts.at(-1) - ts[0] : null,
      roots: roots.size,
      viaRelays: fs.filter((f) => (f.hops?.length ?? 0) > 1).length,
      firstTs: ts[0] ?? null,
    };
  }
  const arr = e1 ? rep.arrivals?.[e1.id] ?? null : null;
  const dexBuyers = e1 ? e1.members.filter((a) => (by.get(a)?.pnl?.buys ?? 0) > 0).length : 0;
  const since = rep.since?.now ? rep.since : null;
  const sinceE1 = since && e1 ? since.entities.find((x) => x.id === e1.id) ?? null : null;
  let exitSoldPct = null;
  if (sinceE1?.exits) {
    const x = sinceE1.exits;
    const base = x.soldOnDex + x.toSameEntity + x.toOwnFundingPath + x.toLinkedHolders + x.toOtherWallets + x.unexplained;
    exitSoldPct = base > 0 ? Math.round((x.soldOnDex / base) * 100) : null;
  }
  return {
    symbol: r.token.symbol,
    scannedAt: r.generatedAt,
    holders: r.market.holderCount,
    cgTop10: r.market.cgTop10Pct,
    fdv: r.market.fdvUsd,
    synthetic: rep.axis.synthetic,
    largestEntityWallets: rep.axis.largestEntityWallets,
    personWallets: rep.axis.personWallets,
    independentAtMost: rep.axis.independentAtMost,
    e1: e1 ? { id: e1.id, wallets: e1.members.length, signals: e1.signals } : null,
    funding,
    arrivals: arr,
    dexBuyers,
    since: since && { scanAt: since.scan.at, nowAt: since.now.at, fdvNow: since.now.fdvUsd, fdvScan: since.scan.fdvUsd, holdersNow: since.now.holderCount, holdersScan: since.scan.holderCount, e1: sinceE1, exitSoldPct },
    operator: Object.values(rep.operators || {}).find((o) => o.otherTokens > 0) ?? null,
    view: rep.view?.view ?? null,
  };
}

// ---------- audit figures from the committed docs ----------
function auditFacts(root) {
  const doc = readFileSync(join(root, "docs", "AUDIT-v1.2.md"), "utf8");
  const row = (label) => {
    const m = doc.match(new RegExp(`\\|\\s*${label}\\s*\\|\\s*(\\d+/\\d+)\\s*\\|\\s*([^|]+)\\|`));
    if (!m) throw new Error(`AUDIT-v1.2.md: row "${label}" not found`);
    return { frac: m[1], v12: m[2].trim().split(/[ ;(]/)[0] };
  };
  const two = doc.match(/Plausible:\s*(\d+\/\d+)/);
  if (!two) throw new Error("AUDIT-v1.2.md: two-signal precision not found");
  return {
    s1Relays: row("S1 through relays"),
    s1Direct: row("S1 direct, new wallets, 24 h"),
    s2Direct: row("S2 direct transfer"),
    s2Common: row("S2 common sender"),
    s3: row("S3 launch block"),
    twoSignal: two[1],
  };
}

/** JSON part (5 requests). The /report DOM part is added by record.mjs while it is on that page. */
export async function loadFacts(root) {
  const [results, hero, live] = [
    await getJson("/api/study/results"),
    await getJson(`/api/report/${HERO_MINT}?view=baseline`),
    await getJson(`/api/report/${LIVE_MINT}?view=baseline`),
  ];
  if (!hero) throw new Error("hero token has no cached report: refusing to open /t/ (it would start a scan)");
  const deep = await getJson(`/api/deep/${HERO_MINT}`); // read-only GET; never POST
  // Warm-up (not recorded): /report is computed once per tick and the example wallet's balances are
  // cached for 5 min, so the recorded loads are fast. Plain GETs, no scan, no RPC credits.
  await fetch(`${BASE}/report`).then((r) => r.text()).catch(() => {});
  await fetch(`${BASE}/api/bags/${EXAMPLE_WALLET}`).then((r) => r.text()).catch(() => {});
  const t0 = Date.parse(results.t0);
  const horizons = Object.fromEntries(results.horizons.map((h) => [h.h, h.ready]));
  return {
    sources: {
      results: `${BASE}/api/study/results`,
      hero: `${BASE}/api/report/${HERO_MINT}?view=baseline`,
      live: `${BASE}/api/report/${LIVE_MINT}?view=baseline`,
      deep: `${BASE}/api/deep/${HERO_MINT}`,
      audit: "docs/AUDIT-v1.2.md",
    },
    hero: tokenFacts(hero),
    live: live ? tokenFacts(live) : null,
    deep: deep?.context ?? null,
    study: {
      t0,
      cohort: results.n.cohort,
      control: results.n.control,
      scanned: results.n.scanned,
      syntheticV1: results.headline.synthetic,
      horizons,
      due7: dayMonth(t0 + 7 * 86400_000),
      tests: results.tests,
      h3: results.h3,
    },
    audit: auditFacts(root),
    report: null, // filled from the /report DOM
  };
}

// ---------- subtitles (text only; timing lives in scenes.mjs) ----------
export const fmt = { int, usdShort, pv, dayMonth };
