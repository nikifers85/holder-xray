// The pre-registered study (docs/PREREG.md): exposure at T0, outcomes at 1/3/5/7 days, H1 and H2.
// Data collection runs in jobs.ts; computeStudy() is pure over what is stored, so /report updates itself.
import { getDb } from "./db";
import { cg } from "./coingecko";
import { ownerBalance } from "./solana";
import { factsFromReport, loadReport, type Report } from "./scan";
import { buildLinkGroups } from "./engine/links";
import { analyze } from "./engine/metrics";
import type { ScanFacts } from "./engine/types";
import { loadCohortFile, type CohortEntry } from "./study";
import { bootstrapMedian, fisherGreater, holm, mannWhitneyLess, median, spearmanNegative } from "./stats";

export const HORIZONS = [1, 3, 5, 7] as const;
const H = 3600_000;
const DAY = 24 * H;

// ---------- exposure ----------

/** Engine metrics using only evidence dated at or before T0 (PREREG §2). */
export function exposureAsOf(report: Report, t0Ms: number) {
  const t0 = t0Ms / 1000;
  const f = factsFromReport(report);
  const facts: ScanFacts = {
    ...f,
    holders: f.holders.map((h) => ((h.funding?.ts ?? 0) > t0 ? { ...h, funding: null, fundingStatus: "unknown" as const } : h)),
    transfers: f.transfers.filter((t) => t.ts <= t0),
    walletTrades: f.walletTrades.filter((t) => t.ts <= t0),
    launchTrades: f.launchTrades.filter((t) => t.ts <= t0),
    previous: null,
    now: Math.min(f.now, t0Ms),
  };
  const groups = buildLinkGroups(facts);
  return analyze(facts, groups);
}

// ---------- baseline report pinned for the study (user rescans never replace it) ----------

export function pinBaseline(mint: string): boolean {
  if (getRow(`${mint}:baseline`, "t0")) return true;
  const r = loadReport(mint);
  // Study scans use CoinGecko's top 40 only (PREREG change 1); a user's top-100 scan is not pinned,
  // the baseline job then runs its own top-40 scan.
  if (!r || r.coverage.topHoldersSource.includes("Solana RPC")) return false;
  putRow(`${mint}:baseline`, "t0", r);
  return true;
}

export function baselineReport(mint: string): Report | null {
  return getRow<Report>(`${mint}:baseline`, "t0");
}

// ---------- stored study rows (snapshots table, keyed "<mint>:<kind>") ----------

function putRow(key: string, day: string, value: unknown) {
  getDb().prepare("INSERT INTO snapshots (mint, day, taken_at, json) VALUES (?, ?, ?, ?) ON CONFLICT(mint, day) DO NOTHING").run(key, day, Date.now(), JSON.stringify(value));
}
function getRow<T>(key: string, day: string): T | null {
  const r = getDb().prepare("SELECT json FROM snapshots WHERE mint = ? AND day = ?").get(key, day) as { json: string } | undefined;
  return r ? (JSON.parse(r.json) as T) : null;
}

interface PricePoint { price: number | null; at: number | null; source: "ohlcv" | "snapshot" | "none" }

/** Hourly close nearest to `t` (within 2 h) from CoinGecko token OHLCV. */
async function ohlcvNear(mint: string, ts: number[]): Promise<PricePoint[]> {
  try {
    const list = (await cg.ohlcv(mint, "hour", 1, 1000)).data.data?.attributes?.ohlcv_list || [];
    return ts.map((t) => {
      let best: [number, number] | null = null;
      for (const r of list) {
        const at = r[0] * 1000;
        if (!best || Math.abs(at - t) < Math.abs(best[0] - t)) best = [at, r[4]];
      }
      return best && Math.abs(best[0] - t) <= 2 * H && best[1] > 0 ? { price: best[1], at: best[0], source: "ohlcv" as const } : { price: null, at: null, source: "none" as const };
    });
  } catch {
    return ts.map(() => ({ price: null, at: null, source: "none" as const }));
  }
}

interface MarketSnap { takenAt: number; priceUsd: number | null; liquidityUsd: number | null; volume24hUsd: number | null; error?: string }

function snapshotNearest(mint: string, t: number): MarketSnap | null {
  const rows = getDb().prepare("SELECT json FROM snapshots WHERE mint = ?").all(mint) as { json: string }[];
  let best: MarketSnap | null = null;
  for (const r of rows) {
    const s = JSON.parse(r.json) as MarketSnap;
    if (!best || Math.abs(s.takenAt - t) < Math.abs(best.takenAt - t)) best = s;
  }
  return best && Math.abs(best.takenAt - t) <= 18 * H ? best : null;
}

interface OutcomeRow { h: number; t0Price: PricePoint; price: PricePoint; snap: MarketSnap | null }

/** Records prices at T0 and T0+h for every token whose horizon has passed (once per token and horizon). */
export async function collectOutcomes(log: (s: string) => void): Promise<string> {
  const file = loadCohortFile();
  if (!file) return "no cohort";
  const t0 = Date.parse(file.t0);
  let n = 0;
  for (const h of HORIZONS) {
    const target = t0 + h * DAY;
    if (Date.now() < target + H) continue;
    const before = n;
    for (const e of [...file.cohort, ...file.control]) {
      if (getRow(`${e.mint}:outcome`, `h${h}`)) continue;
      const [p0, ph] = await ohlcvNear(e.mint, [t0, target]);
      const t0Price = p0.price !== null ? p0 : { price: e.t0.priceUsd, at: t0, source: "snapshot" as const };
      const snap = snapshotNearest(e.mint, target);
      const price = ph.price !== null ? ph : snap?.priceUsd ? { price: snap.priceUsd, at: snap.takenAt, source: "snapshot" as const } : ph;
      putRow(`${e.mint}:outcome`, `h${h}`, { h, t0Price, price, snap } satisfies OutcomeRow);
      n++;
    }
    if (n > before) log(`outcomes h${h}: ${n - before} rows`);
  }
  return `${n} outcome rows`;
}

/** H2: summed on-chain balance of each multi-wallet entity (as of T0) at T0+48 h. */
export async function collectH2(log: (s: string) => void): Promise<string> {
  const file = loadCohortFile();
  if (!file) return "no cohort";
  const t0 = Date.parse(file.t0);
  if (Date.now() < t0 + 48 * H) return "not yet";
  let n = 0;
  for (const e of file.cohort) {
    if (getRow(`${e.mint}:h2`, "t48")) continue;
    const r = baselineReport(e.mint);
    if (!r) continue;
    const ents = exposureAsOf(r, t0).entities.filter((x) => x.members.length >= 2);
    const balances: Record<string, number | null> = {};
    for (const a of ents.flatMap((x) => x.members).slice(0, 150)) {
      try {
        balances[a] = await ownerBalance(a, e.mint);
      } catch {
        balances[a] = null;
      }
    }
    putRow(`${e.mint}:h2`, "t48", { at: Date.now(), entities: ents.map((x) => ({ id: x.id, members: x.members })), balances });
    n++;
  }
  if (n) log(`h2: ${n} tokens`);
  return `${n} tokens`;
}

// ---------- results ----------

interface TokenRow {
  mint: string;
  symbol: string;
  group: "cohort" | "control";
  launchpad: string;
  scanned: boolean;
  naive: number | null;
  real: number | null;
  hidden: number | null;
  bigSpread: boolean | null; // one entity >= 10 % of supply across >= 3 wallets
  ret: Record<string, number | null>;
  dead: Record<string, boolean | null>;
  h2Flag: boolean | null;
  ret48to7: number | null;
}

function isDead(o: OutcomeRow): boolean {
  if (o.price.price === null && (!o.snap || o.snap.error)) return true; // missing from CoinGecko
  if (o.snap && o.snap.liquidityUsd !== null && o.snap.liquidityUsd < 5000) return true;
  if (o.snap && o.snap.volume24hUsd !== null && o.snap.volume24hUsd < 1000) return true;
  if (o.price.price !== null && o.t0Price.price) return o.price.price <= 0.1 * o.t0Price.price;
  return false;
}

function t0Balance(mint: string, members: string[], report: Report): Record<string, number | null> {
  const snap = getRow<{ top: { address: string; amount: number }[] }>(mint, loadCohortFile()!.t0.slice(0, 10));
  const fromSnap = new Map((snap?.top || []).map((x) => [x.address, x.amount]));
  const fromReport = new Map(report.holders.map((h) => [h.address, h.amount]));
  return Object.fromEntries(members.map((m) => [m, fromSnap.get(m) ?? fromReport.get(m) ?? null]));
}

export function tokenRows(): TokenRow[] {
  const file = loadCohortFile();
  if (!file) return [];
  const t0 = Date.parse(file.t0);
  return [...file.cohort, ...file.control].map((e: CohortEntry) => {
    const r = baselineReport(e.mint);
    const ex = r ? exposureAsOf(r, t0) : null;
    const ret: Record<string, number | null> = {};
    const dead: Record<string, boolean | null> = {};
    for (const h of HORIZONS) {
      const o = getRow<OutcomeRow>(`${e.mint}:outcome`, `h${h}`);
      dead[`d${h}`] = o ? isDead(o) : null;
      ret[`d${h}`] = o && o.price.price !== null && o.t0Price.price ? o.price.price / o.t0Price.price - 1 : null;
    }
    let h2Flag: boolean | null = null;
    const h2 = getRow<{ entities: { id: string; members: string[] }[]; balances: Record<string, number | null> }>(`${e.mint}:h2`, "t48");
    if (h2 && r) {
      h2Flag = h2.entities.some((ent) => {
        const before = t0Balance(e.mint, ent.members, r);
        const b0 = ent.members.reduce((s, m) => s + (before[m] ?? 0), 0);
        const known = ent.members.every((m) => h2.balances[m] !== null && before[m] !== null);
        const b1 = ent.members.reduce((s, m) => s + (h2.balances[m] ?? 0), 0);
        return known && b0 > 0 && b1 <= 0.9 * b0;
      });
    }
    // Return from T0+48h to T0+7d, both from hourly OHLCV closes stored with the 7-day outcome (price ratio).
    const o7 = getRow<OutcomeRow>(`${e.mint}:outcome`, "h7");
    const p48 = getRow<{ price: number | null }>(`${e.mint}:p48`, "t48");
    const ret48to7 = o7?.price.price && p48?.price ? o7.price.price / p48.price - 1 : null;
    return {
      mint: e.mint, symbol: e.symbol, group: e.group, launchpad: e.launchpad, scanned: !!r,
      naive: ex?.metrics.naiveTop10 ?? null, real: ex?.metrics.realTop10 ?? null, hidden: ex?.metrics.hiddenConcentration ?? null,
      bigSpread: ex ? ex.entities.some((x) => x.pct >= 10 && x.members.length >= 3) : null,
      ret, dead, h2Flag, ret48to7,
    };
  });
}

/** Price at T0+48h (hourly close), for H2's outcome window. */
export async function collectP48(): Promise<string> {
  const file = loadCohortFile();
  if (!file) return "no cohort";
  const t = Date.parse(file.t0) + 48 * H;
  if (Date.now() < t + H) return "not yet";
  let n = 0;
  for (const e of file.cohort) {
    if (getRow(`${e.mint}:p48`, "t48")) continue;
    const [p] = await ohlcvNear(e.mint, [t]);
    putRow(`${e.mint}:p48`, "t48", p);
    n++;
  }
  return `${n} tokens`;
}

export function computeStudy() {
  const file = loadCohortFile();
  const rows = tokenRows();
  const cohort = rows.filter((r) => r.group === "cohort");
  const control = rows.filter((r) => r.group === "control");
  const scanned = cohort.filter((r) => r.hidden !== null);
  const hiddenVals = scanned.map((r) => r.hidden!);

  // Quintiles on ranks of hidden concentration, ties broken by naive top-10 (PREREG §4).
  const sorted = [...scanned].sort((a, b) => a.hidden! - b.hidden! || a.naive! - b.naive!);
  const q = (i: number) => Math.min(4, Math.floor((i * 5) / Math.max(1, sorted.length)));
  const quintile = new Map(sorted.map((r, i) => [r.mint, q(i) + 1]));

  const byHorizon = HORIZONS.map((h) => {
    const k = `d${h}`;
    const quint = [1, 2, 3, 4, 5].map((qq) => {
      const rs = sorted.filter((r) => quintile.get(r.mint) === qq);
      const rets = rs.map((r) => r.ret[k]).filter((x): x is number => x !== null);
      const deadKnown = rs.filter((r) => r.dead[k] !== null);
      return { quintile: qq, n: rs.length, hiddenRange: rs.length ? [rs[0].hidden!, rs[rs.length - 1].hidden!] : null, medianReturn: bootstrapMedian(rets), deaths: deadKnown.filter((r) => r.dead[k]).length, deathN: deadKnown.length };
    });
    const ctl = control.map((r) => r.ret[k]).filter((x): x is number => x !== null);
    return { h, ready: rows.some((r) => r.dead[k] !== null), quintiles: quint, control: { medianReturn: bootstrapMedian(ctl), deaths: control.filter((r) => r.dead[k]).length, n: control.filter((r) => r.dead[k] !== null).length } };
  });

  // H1 tests at 7 days.
  const with7 = scanned.filter((r) => r.ret.d7 !== null);
  const spear = spearmanNegative(with7.map((r) => r.hidden!), with7.map((r) => r.ret.d7!));
  const q5 = sorted.filter((r) => quintile.get(r.mint) === 5 && r.dead.d7 !== null);
  const q1 = sorted.filter((r) => quintile.get(r.mint) === 1 && r.dead.d7 !== null);
  const fisher = q5.length && q1.length ? fisherGreater(q5.filter((r) => r.dead.d7).length, q5.length, q1.filter((r) => r.dead.d7).length, q1.length) : NaN;
  // H2.
  const h2rows = scanned.filter((r) => r.h2Flag !== null && r.ret48to7 !== null);
  const flagged = h2rows.filter((r) => r.h2Flag).map((r) => r.ret48to7!);
  const notFlagged = h2rows.filter((r) => !r.h2Flag).map((r) => r.ret48to7!);
  const mw = mannWhitneyLess(flagged, notFlagged);
  const adj = holm([spear.p, fisher, mw.p]);

  const pads = [...new Set(scanned.map((r) => r.launchpad))].map((p) => {
    const rs = scanned.filter((r) => r.launchpad === p);
    return { launchpad: p, n: rs.length, medianHidden: median(rs.map((r) => r.hidden!)), pctBigSpread: rs.length ? (100 * rs.filter((r) => r.bigSpread).length) / rs.length : null };
  }).sort((a, b) => b.n - a.n);

  return {
    t0: file?.t0 ?? null,
    n: { cohort: cohort.length, control: control.length, scanned: scanned.length },
    headline: {
      medianHidden: bootstrapMedian(hiddenVals),
      pctWithHidden: scanned.length ? (100 * scanned.filter((r) => r.hidden! > 0).length) / scanned.length : null,
      pctBigSpread: scanned.length ? (100 * scanned.filter((r) => r.bigSpread).length) / scanned.length : null,
    },
    distribution: hiddenVals,
    launchpads: pads,
    horizons: byHorizon,
    tests: {
      h1Spearman: { ...spear, pHolm: adj[0] },
      h1Fisher: { p: fisher, pHolm: adj[1], q5: { deaths: q5.filter((r) => r.dead.d7).length, n: q5.length }, q1: { deaths: q1.filter((r) => r.dead.d7).length, n: q1.length } },
      h2MannWhitney: { ...mw, pHolm: adj[2], medianFlagged: median(flagged), medianNotFlagged: median(notFlagged) },
    },
    rows,
  };
}

let studyCache: { at: number; value: ReturnType<typeof computeStudy> } | null = null;
/** computeStudy() cached for 10 minutes (it re-runs the engine on every baseline report). */
export function cachedStudy() {
  if (!studyCache || Date.now() - studyCache.at > 10 * 60_000) studyCache = { at: Date.now(), value: computeStudy() };
  return studyCache.value;
}
