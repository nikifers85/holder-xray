// Deep X-ray (B2): the long tail beyond the top 40. Full holder list from chain (tokens with <= 20k holders),
// a seeded random sample of tail wallets, first-funder tracing, and an ESTIMATE with a 95 % interval of
// how many tail wallets share a root funder with this token's linked entities. Never part of the study:
// stored under its own cache key, read by no study code.
import { cacheGet, cacheSet, getDb } from "./db";
import { dailyFingerprint, readStored, writeStored } from "./storedCache";
import { DEEP_PAUSED_TEXT, deepAffordable } from "./budget";
import { sinceScan } from "./since";
import { isOnCurve } from "./base58";
import { allHoldersFromChain, rpcMode } from "./solana";
import { evaluate, loadReport, loadView, traceFunding } from "./scan";
import { isService } from "./engine/v11";
import { holderAxis } from "./payload";
import { rng } from "./stats";
import { EXCHANGES } from "./services";

export const DEEP_MAX_HOLDERS = 20_000;
// Helius plan check 2026-12-08: /v1/wallet/{a}/funded-by answers 403 (paid plans only), so the key is on
// the free plan: sample 60 wallets and precompute only the 30 largest v1.2 synthetic bases.
export const DEEP_SAMPLE = Number(process.env.DEEP_SAMPLE || 60);
export const DEEP_PRECOMPUTE = Number(process.env.DEEP_PRECOMPUTE || 30);
const KEY = (mint: string) => `deep:v1:${mint}`;
// A finished Deep X-ray never expires: it is served with the date it ran (Addendum 11-dic (e) §3).
const TTL = 10 * 365 * 864e5;

export interface DeepResult {
  mint: string;
  status: "running" | "done" | "error";
  startedAt: number;
  finishedAt: number | null;
  error?: string;
  seed: number;
  holdersOnChain: number;
  tailHolders: number; // person-like owners outside the analysed top 40
  sampled: number;
  traced: number;
  sharedWithTopEntities: number; // sampled wallets whose root funder is a root of a top-40 entity
  sharedWithinSample: number; // sampled wallets whose root funder also funded another sampled wallet
  estimate: { share: number; lo: number; hi: number; wallets: number; walletsLo: number; walletsHi: number } | null;
  roots: { root: string; sampled: number; topEntity: boolean }[];
}

/** Wilson score interval for k successes in n (95 %). */
export function wilson(k: number, n: number) {
  if (!n) return { p: 0, lo: 0, hi: 0 };
  const z = 1.96, p = k / n, d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return { p, lo: Math.max(0, c - h), hi: Math.min(1, c + h) };
}

function seedFor(mint: string) {
  let h = 2166136261;
  for (const ch of mint) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}

export function deepResult(mint: string): DeepResult | null {
  const r = cacheGet<DeepResult>(KEY(mint), true)?.value ?? null;
  // A run left "running" by a restart is reported as interrupted, never as running forever.
  if (r && r.status === "running" && !running.has(mint) && Date.now() - r.startedAt > 30 * 60_000) return { ...r, status: "error", error: "interrupted (server restart); it will be run again" };
  return r;
}

const running = new Set<string>();

/**
 * Whether the token collapsed after the scan (Addendum 9-dic §3): the Deep X-ray reads the holders on
 * chain when it runs, so after a collapse it describes the wallets left, not the scanned base.
 * Collapsed = holders on chain < half the holders at scan, or the latest CoinGecko snapshot meets the
 * study's death rule against the scan (liquidity < $5k, 24 h volume < $1k, or price <= 10 % of scan price).
 */
export function deepContext(mint: string, res: DeepResult | null) {
  // The scan the token page shows: a study token's pinned baseline, else the latest scan (12-dic (c) §3.2).
  const r = loadView(mint)?.report ?? null;
  if (!r) return null;
  const now = sinceScan(r, [])?.now ?? null;
  const p0 = r.market.priceUsd;
  const dead = !!now && ((now.liquidityUsd ?? Infinity) < 5_000 || (now.volume24hUsd ?? Infinity) < 1_000 || (p0 !== null && now.priceUsd !== null && now.priceUsd <= 0.1 * p0));
  const shrank = !!res && res.status === "done" && r.market.holderCount !== null && res.holdersOnChain < 0.5 * r.market.holderCount;
  return {
    scanAt: r.generatedAt, scanHolders: r.market.holderCount, scanFdvUsd: r.market.fdvUsd,
    nowAt: now?.at ?? null, nowHolders: now?.holderCount ?? null, nowFdvUsd: now?.fdvUsd ?? null,
    collapsed: dead || shrank,
  };
}

export function deepState(mint: string) {
  const result = deepResult(mint);
  return { eligibility: deepEligibility(mint), result, precomputed: deepTargets().includes(mint), context: deepContext(mint, result) };
}

export function deepEligibility(mint: string): { ok: boolean; reason?: string; paused?: boolean } {
  const r = loadReport(mint);
  if (!r) return { ok: false, reason: "scan the token first" };
  if (rpcMode() !== "helius") return { ok: false, reason: "needs the RPC key on the server" };
  // On request it is launched or run again only if >= 3,000 credits stay for scans after it (11-dic (e) §3).
  if (!deepAffordable()) return { ok: false, paused: true, reason: DEEP_PAUSED_TEXT };
  if (r.market.holderCount === null || r.market.holderCount > DEEP_MAX_HOLDERS) return { ok: false, reason: `only for tokens with up to ${DEEP_MAX_HOLDERS.toLocaleString("en-US")} holders` };
  return { ok: true };
}

export async function runDeep(mint: string, sample = DEEP_SAMPLE): Promise<DeepResult> {
  const r = loadReport(mint)!;
  const seed = seedFor(mint);
  const res: DeepResult = {
    mint, status: "running", startedAt: Date.now(), finishedAt: null, seed, holdersOnChain: 0, tailHolders: 0, sampled: 0, traced: 0,
    sharedWithTopEntities: 0, sharedWithinSample: 0, estimate: null, roots: [],
  };
  if (running.has(mint)) return res;
  running.add(mint);
  cacheSet(KEY(mint), res, TTL);
  try {
    const all = await allHoldersFromChain(mint, r.token.decimals);
    res.holdersOnChain = all.length;
    const analysed = new Set(r.holders.slice(0, 40).map((h) => h.address));
    const nonPerson = new Set(r.holders.filter((h) => h.kind !== "person").map((h) => h.address));
    // Tail = on-curve owners (a program-owned account is not a person), not exchanges, not in the top 40.
    const tail = all.filter((h) => !analysed.has(h.owner) && !nonPerson.has(h.owner) && !EXCHANGES[h.owner] && isOnCurve(h.owner));
    res.tailHolders = tail.length;
    // Seeded Fisher–Yates: the same mint always draws the same sample.
    const rand = rng(seed);
    const idx = tail.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    const picked = idx.slice(0, Math.min(sample, tail.length)).map((i) => tail[i].owner);
    res.sampled = picked.length;
    const ev = evaluate(r, { highConfidenceOnly: false, includeNonPersons: false, engine: "v1.2" });
    const by = new Map(r.holders.map((h) => [h.address, h]));
    const topRoots = new Set(ev.entities.filter((e) => e.members.length >= 2).flatMap((e) => e.members.map((m) => by.get(m)?.funding).filter((f) => f?.rootKind === "wallet").map((f) => f!.root)));
    const rootOf = new Map<string, string>();
    for (const w of picked) {
      try {
        const t = await traceFunding(w);
        // Engine v1.2: a path through a registry service never links.
        if (t.fact) { res.traced++; if (t.fact.rootKind === "wallet" && !t.fact.hops.some((a) => isService(a))) rootOf.set(w, t.fact.root); }
      } catch { /* an untraced wallet stays unknown */ }
    }
    const count = new Map<string, number>();
    for (const root of rootOf.values()) count.set(root, (count.get(root) || 0) + 1);
    res.sharedWithTopEntities = [...rootOf.values()].filter((x) => topRoots.has(x)).length;
    res.sharedWithinSample = [...rootOf.values()].filter((x) => (count.get(x) || 0) >= 2).length;
    res.roots = [...count].filter(([root, n]) => n >= 2 || topRoots.has(root)).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([root, n]) => ({ root, sampled: n, topEntity: topRoots.has(root) }));
    // Estimate over traced wallets only; untraced ones are unknown, not "independent".
    const linked = [...rootOf.values()].filter((x) => topRoots.has(x) || (count.get(x) || 0) >= 2).length;
    if (res.traced) {
      const w = wilson(linked, res.traced);
      res.estimate = { share: w.p, lo: w.lo, hi: w.hi, wallets: Math.round(w.p * res.tailHolders), walletsLo: Math.round(w.lo * res.tailHolders), walletsHi: Math.round(w.hi * res.tailHolders) };
    }
    res.status = "done";
  } catch (e) {
    res.status = "error";
    res.error = (e as Error).message.slice(0, 200);
  } finally {
    res.finishedAt = Date.now();
    cacheSet(KEY(mint), res, TTL);
    running.delete(mint);
  }
  return res;
}

/** Precomputed first (Addendum 8-dic (2) §6): the two all-transfer synthetic bases shown as examples. */
const DEEP_FIRST = ["sinp3FLUBfTbB95YbpErcaWMhseckaaP9Z2LYjxpump", "6Yn92EP2RUysmYU8Rh1CRXuJ7nhn2rhn4sstxsH5pump"];

/** The v1.2 synthetic bases to precompute: largest entity first, tokens with <= 20k holders only. */
// Module state on globalThis: Next.js bundles this file into several copies (instrumentation, routes, pages);
// one shared store lets the startup warm-up serve the first page (Addendum 11-dic (d) §2).
const G = globalThis as unknown as { __hxDeep?: { targets: { at: number; list: string[] } | null; live: { key: string; mint: string | null } | null; liveHistory: { key: string; spans: StillLiveSpan[] } | null } };
const DS = (G.__hxDeep ??= { targets: null, live: null, liveHistory: null });
export function deepTargets(limit = DEEP_PRECOMPUTE): string[] {
  if (DS.targets && Date.now() - DS.targets.at < 30 * 60_000) return DS.targets.list.slice(0, limit);
  const rows: { mint: string; wallets: number; pct: number }[] = [];
  for (const { mint } of getDb().prepare("SELECT mint FROM reports").all() as { mint: string }[]) {
    const r = loadReport(mint);
    if (!r || r.market.holderCount === null || r.market.holderCount > DEEP_MAX_HOLDERS) continue;
    const ev = evaluate(r, { highConfidenceOnly: false, includeNonPersons: false, engine: "v1.2" });
    const ax = holderAxis(r, ev.entities);
    if (!ax.synthetic) continue;
    rows.push({ mint, wallets: ax.largestEntityWallets, pct: Math.max(0, ...ev.entities.map((e) => e.pct)) });
  }
  const first = (m: string) => (DEEP_FIRST.includes(m) ? DEEP_FIRST.indexOf(m) : DEEP_FIRST.length);
  DS.targets = { at: Date.now(), list: rows.sort((a, b) => first(a.mint) - first(b.mint) || b.wallets - a.wallets || b.pct - a.pct).map((r) => r.mint) };
  return DS.targets.list.slice(0, limit);
}

/** Runs at most one missing precomputation (called from the job tick). */
export async function precomputeDeep(canSpend: () => boolean, log: (s: string) => void): Promise<void> {
  if (rpcMode() !== "helius" || process.env.DEEP_PRECOMPUTE === "0") return;
  for (const mint of deepTargets()) {
    const prev = deepResult(mint);
    if (prev && (prev.status === "done" || prev.status === "running")) continue;
    if (prev && prev.status === "error" && Date.now() - prev.startedAt < 6 * 3600_000) continue;
    if (!canSpend()) return log("deep x-ray precompute paused: daily RPC cap");
    const r = await runDeep(mint);
    log(`deep x-ray ${mint} ${r.status} traced ${r.traced}/${r.sampled}`);
    return;
  }
}

/**
 * The best "still live" example: a synthetic token (engine v1.2) with a usable Deep X-ray that has not collapsed,
 * ranked by current liquidity from the latest CoinGecko snapshot. Recomputed when the day's snapshot enters or a
 * Deep X-ray finishes (dailyFingerprint).
 */
// The pick and the row's history change only when the day's snapshot enters or a Deep X-ray finishes (11-dic (e) §1):
// both are keyed by that fingerprint, in memory and in SQLite, never by age.
export function bestLiveExample(): string | null {
  const key = dailyFingerprint();
  if (DS.live && DS.live.key === key) return DS.live.mint;
  const saved = readStored<{ mint: string | null }>("live-pick", key);
  if (saved) {
    DS.live = { key, mint: saved.mint };
    return saved.mint;
  }
  let best: { mint: string; liq: number } | null = null;
  for (const mint of deepTargets(500)) {
    const res = deepResult(mint);
    if (!res || res.status !== "done" || !res.estimate || res.traced < 20) continue;
    const ctx = deepContext(mint, res);
    if (!ctx || ctx.collapsed) continue;
    const r = loadReport(mint);
    if (!r) continue;
    const now = sinceScan(r, [])?.now;
    const liq = now?.liquidityUsd ?? null;
    if (liq === null) continue;
    if (!best || liq > best.liq) best = { mint, liq };
  }
  DS.live = { key, mint: best?.mint ?? null };
  writeStored("live-pick", key, { mint: DS.live.mint });
  return DS.live.mint;
}

/** The home page's "Still live" row went live on 9 Dec 2026 (b4b2126, deployed 17:13 UTC). */
export const STILL_LIVE_SINCE = "2026-12-09";
export const STILL_LIVE_SINCE_AT = "2026-12-09T17:13:00Z";
export interface StillLiveSpan { mint: string; symbol: string; from: string; to: string; fdvShown: number | null; fdvNow: number | null; nowAt: number | null }

export interface LiveCand { mint: string; symbol: string; finishedAt: number; scannedAt: number; priceT0: number | null; holdersT0: number | null; holdersOnChain: number }
type DaySnap = { takenAt: number; priceUsd: number | null; fdvUsd: number | null; liquidityUsd: number | null; volume24hUsd?: number | null };
/**
 * The row's rule replayed day by day (pure, for tests). A Deep X-ray counts for a day only if it had finished by the
 * end of that day, so one run today can change the row from today on and never an earlier day (11-dic (c) §1.5).
 */
export function liveSpans(days: string[], cands: LiveCand[], snapOf: (mint: string, day: string) => DaySnap | null): StillLiveSpan[] {
  const spans: StillLiveSpan[] = [];
  for (const day of days) {
    const end = Date.parse(`${day}T23:59:59.999Z`);
    let best: { mint: string; symbol: string; liq: number; fdv: number | null } | null = null;
    for (const c of cands) {
      if (c.finishedAt > end) continue;
      const s = snapOf(c.mint, day);
      if (!s || s.takenAt <= c.scannedAt) continue;
      const dead = (s.liquidityUsd ?? Infinity) < 5_000 || (s.volume24hUsd ?? Infinity) < 1_000 || (c.priceT0 !== null && s.priceUsd !== null && s.priceUsd <= 0.1 * c.priceT0);
      const shrank = c.holdersT0 !== null && c.holdersOnChain < 0.5 * c.holdersT0;
      if (dead || shrank || s.liquidityUsd === null) continue;
      if (!best || s.liquidityUsd > best.liq) best = { mint: c.mint, symbol: c.symbol, liq: s.liquidityUsd, fdv: s.fdvUsd };
    }
    if (!best) continue;
    const last = spans[spans.length - 1];
    if (last && last.mint === best.mint) last.to = day;
    else spans.push({ mint: best.mint, symbol: best.symbol, from: day, to: day, fdvShown: best.fdv, fdvNow: null, nowAt: null });
  }
  return spans;
}
/**
 * Which token the "Still live" row showed on each day since it went live (Addendum 11-dic §2.1), rebuilt with
 * bestLiveExample()'s rule on each day's stored snapshot: a v1.2 synthetic base with a finished Deep X-ray (>= 20
 * traced wallets, finished by the end of that day) that had not collapsed by that day's snapshot, most liquidity
 * in that snapshot. Consecutive days with the same token form one span. No API calls.
 */
export function stillLiveHistory(): StillLiveSpan[] {
  // The row runs to today: the current UTC day is part of the key.
  const key = `${dailyFingerprint()}:${new Date().toISOString().slice(0, 10)}`;
  if (DS.liveHistory && DS.liveHistory.key === key) return DS.liveHistory.spans;
  const saved = readStored<StillLiveSpan[]>("live-history", key);
  if (saved) {
    DS.liveHistory = { key, spans: saved };
    return saved;
  }
  const d = getDb();
  const days = (d.prepare("SELECT DISTINCT day FROM snapshots WHERE day >= ? AND day GLOB '[0-9][0-9][0-9][0-9]-*' ORDER BY day").all(STILL_LIVE_SINCE) as { day: string }[]).map((x) => x.day);
  type Snap = { takenAt: number; priceUsd: number | null; fdvUsd: number | null; liquidityUsd: number | null; volume24hUsd?: number | null };
  const snapOf = (mint: string, day: string) => {
    const r = d.prepare("SELECT json FROM snapshots WHERE mint = ? AND day = ?").get(mint, day) as { json: string } | undefined;
    return r ? (JSON.parse(r.json) as Snap) : null;
  };
  const cands = deepTargets(500)
    .map((mint) => ({ mint, res: deepResult(mint), r: loadReport(mint) }))
    .filter((c) => c.r && c.res && c.res.status === "done" && c.res.estimate && c.res.traced >= 20 && c.res.finishedAt);
  const spans = liveSpans(
    days,
    cands.map(({ mint, res, r }) => ({ mint, symbol: r!.token.symbol, finishedAt: res!.finishedAt!, scannedAt: r!.generatedAt, priceT0: r!.market.priceUsd, holdersT0: r!.market.holderCount, holdersOnChain: res!.holdersOnChain })),
    snapOf,
  );
  for (const s of spans) {
    const r = d.prepare("SELECT json FROM snapshots WHERE mint = ? AND day GLOB '[0-9][0-9][0-9][0-9]-*' ORDER BY day DESC LIMIT 1").get(s.mint) as { json: string } | undefined;
    const now = r ? (JSON.parse(r.json) as Snap) : null;
    s.fdvNow = now?.fdvUsd ?? null;
    s.nowAt = now?.takenAt ?? null;
  }
  DS.liveHistory = { key, spans };
  writeStored("live-history", key, spans);
  return spans;
}
