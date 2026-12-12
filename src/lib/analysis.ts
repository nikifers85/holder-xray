// The pre-registered study (docs/PREREG.md): exposure at T0, outcomes at 1/3/5/7 days, H1 and H2.
// Data collection runs in jobs.ts; computeStudy() is pure over what is stored, so /report updates itself.
import { getDb, kvGet } from "./db";
import { readStored, snapshotFingerprint, writeStored } from "./storedCache";
import { cg } from "./coingecko";
import { addressProfile, firstFunding, ownerBalance } from "./solana";
import { evidenceFromCache } from "./evidence";
import { EXCHANGES } from "./services";
import { factsFromReport, loadReport, traceFunding, type EngineVersion, type Report } from "./scan";
import { corroborateV12, factsV11, groupsV11, groupsV12 } from "./engine/v11";
import { buildLinkGroups } from "./engine/links";
import { analyze } from "./engine/metrics";
import type { ScanFacts } from "./engine/types";
import { loadCohortFile, type CohortEntry } from "./study";
import { bootstrapMedian, fisherGreater, holm, mannWhitneyLess, median, rng, spearmanNegative, quantile, tieSafeGroups } from "./stats";

export const HORIZONS = [1, 3, 5, 7] as const;
const H = 3600_000;
const DAY = 24 * H;

// ---------- exposure ----------

/** Engine metrics using only evidence dated at or before T0 (PREREG §2). */
export function exposureAsOf(report: Report, t0Ms: number, engine: EngineVersion = "v1") {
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
  if (engine === "v1.1") return analyze(factsV11(facts), groupsV11(facts, groups));
  if (engine === "v1.2") return analyze(factsV11(facts), groupsV12(facts, groups), { highConfidenceOnly: false, includeNonPersons: false, corroborate: corroborateV12 });
  return analyze(facts, groups);
}

// ---------- baseline report pinned for the study (user rescans never replace it) ----------

export function pinBaseline(mint: string): boolean {
  if (getRow(`${mint}:baseline`, "t0")) return true;
  const r = loadReport(mint);
  // Study scans use CoinGecko's top 40 only (PREREG change 1); a user's top-100 scan is not pinned,
  // the baseline job then runs its own top-40 scan.
  if (!r || r.coverage.topHoldersSource.includes("Solana RPC") || r.coverage.fundingPaused) return false;
  putRow(`${mint}:baseline`, "t0", r);
  return true;
}

export function baselineReport(mint: string): Report | null {
  return getRow<Report>(`${mint}:baseline`, "t0");
}

/** Adds raw evidence (from the local cache) to pinned baselines and stored reports that lack it. */
export function backfillEvidence(): number {
  const d = getDb();
  let n = 0;
  const pinned = d.prepare("SELECT mint, json FROM snapshots WHERE mint LIKE '%:baseline' AND day = 't0'").all() as { mint: string; json: string }[];
  for (const row of pinned) {
    const r = JSON.parse(row.json) as Report;
    if (r.evidence) continue;
    r.evidence = evidenceFromCache(r);
    d.prepare("UPDATE snapshots SET json = ? WHERE mint = ? AND day = 't0'").run(JSON.stringify(r), row.mint);
    touchStudyData();
    n++;
  }
  const reps = d.prepare("SELECT mint, json FROM reports").all() as { mint: string; json: string }[];
  for (const row of reps) {
    const r = JSON.parse(row.json) as Report;
    if (r.evidence) continue;
    r.evidence = evidenceFromCache(r);
    d.prepare("UPDATE reports SET json = ? WHERE mint = ?").run(JSON.stringify(r), row.mint);
    n++;
  }
  return n;
}

/**
 * Data-collection fix (7-dic): first-funding lookups that failed because the RPC request did not accept
 * version-1 transactions are retried with the corrected request. Link rules (engine v1) are unchanged;
 * the pinned baseline's groups are recomputed with the same v1 rules.
 */
export async function retraceVersionErrors(log: (s: string) => void, budgetOk: () => boolean): Promise<void> {
  const d = getDb();
  const pinned = d.prepare("SELECT mint, json FROM snapshots WHERE mint LIKE '%:baseline' AND day = 't0'").all() as { mint: string; json: string }[];
  for (const row of pinned) {
    const r = JSON.parse(row.json) as Report;
    const bad = r.holders.filter((h) => h.kind === "person" && (h.fundingNote || "").includes("Transaction version"));
    if (!bad.length) continue;
    if (!budgetOk()) return;
    let fixed = 0;
    for (const h of bad) {
      try {
        const f = await traceFunding(h.address);
        h.funding = f.fact;
        h.fundingStatus = f.fact ? "found" : "unknown";
        h.fundingNote = f.note ? f.note : undefined;
        if (!h.fundingNote) delete h.fundingNote;
        fixed++;
      } catch (e) {
        h.fundingNote = `RPC error after retry: ${(e as Error).message.slice(0, 60)}`;
      }
    }
    r.groups = buildLinkGroups(factsFromReport(r));
    if (r.evidence) r.evidence.check = `${r.evidence.check || ""}; retraced ${fixed} wallets (tx version fix)`;
    d.prepare("UPDATE snapshots SET json = ? WHERE mint = ? AND day = 't0'").run(JSON.stringify(r), row.mint);
    touchStudyData();
    const cur = loadReport(r.mint);
    if (cur && cur.generatedAt === r.generatedAt) d.prepare("UPDATE reports SET json = ? WHERE mint = ?").run(JSON.stringify(r), r.mint);
    log(`retraced ${fixed}/${bad.length} wallets in ${r.mint}`);
  }
}

/**
 * Family data (audit, 7-dic): for every wallet-kind funding root of a baseline's holders, its own first
 * funder (one hop up) and that address's kind. Cached forever; one marker row per token when complete.
 */
export async function collectUpstream(mints: string[], log: (s: string) => void, budgetOk: () => boolean, deadline: number): Promise<void> {
  let done = 0;
  for (const mint of mints) {
    if (getRow(`${mint}:upstream`, "v1")) continue;
    const r = baselineReport(mint);
    if (!r) continue;
    const roots = [...new Set(r.holders.filter((h) => h.kind === "person" && h.funding?.rootKind === "wallet").map((h) => h.funding!.root))];
    let complete = true;
    for (const root of roots) {
      if (!budgetOk() || Date.now() > deadline) {
        complete = false;
        break;
      }
      try {
        const up = await firstFunding(root);
        if (up.status === "found" && !EXCHANGES[up.funder]) await addressProfile(up.funder);
      } catch {
        /* recorded as unknown in the audit */
      }
    }
    if (!complete) break;
    putRow(`${mint}:upstream`, "v1", { roots: roots.length, at: Date.now() });
    done++;
  }
  if (done) log(`upstream funders: ${done} tokens`);
}

// ---------- stored study rows (snapshots table, keyed "<mint>:<kind>") ----------

function putRow(key: string, day: string, value: unknown) {
  getDb().prepare("INSERT INTO snapshots (mint, day, taken_at, json) VALUES (?, ?, ?, ?) ON CONFLICT(mint, day) DO NOTHING").run(key, day, Date.now(), JSON.stringify(value));
}
function replaceRow(key: string, day: string, value: unknown) {
  getDb().prepare("UPDATE snapshots SET json = ? WHERE mint = ? AND day = ?").run(JSON.stringify(value), key, day);
  touchStudyData();
}
/**
 * A stored study row was rewritten in place (its taken_at does not move): bump the marker row so the data fingerprint
 * changes and the study caches are recomputed (they are no longer recomputed on a timer, 12-dic (b) §2).
 */
export function touchStudyData() {
  getDb().prepare("INSERT INTO snapshots (mint, day, taken_at, json) VALUES ('study:rev', 'rev', ?, '{}') ON CONFLICT(mint, day) DO UPDATE SET taken_at = excluded.taken_at").run(Date.now());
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

/**
 * H2 flag for one token. true: some entity with every balance known fell to <= 90 % of its T0 balance.
 * false: every entity is fully known and none fell. null (unknown): otherwise. A balance that could not
 * be read is null, never 0 (a read that finds no token account is a real 0).
 */
export function h2FlagFor(
  entities: { members: string[] }[],
  before: Record<string, number | null | undefined>,
  after: Record<string, number | null | undefined>,
): boolean | null {
  let allKnown = true;
  for (const ent of entities) {
    const known = ent.members.every((m) => typeof before[m] === "number" && typeof after[m] === "number");
    if (!known) {
      allKnown = false;
      continue;
    }
    const b0 = ent.members.reduce((s, m) => s + (before[m] as number), 0);
    const b1 = ent.members.reduce((s, m) => s + (after[m] as number), 0);
    if (b0 > 0 && b1 <= 0.9 * b0) return true;
  }
  return allKnown ? false : null;
}

/** H2: summed on-chain balance of each multi-wallet entity (as of T0) at T0+48 h. */
export async function collectH2(log: (s: string) => void): Promise<string> {
  const file = loadCohortFile();
  if (!file) return "no cohort";
  const t0 = Date.parse(file.t0);
  if (Date.now() < t0 + 48 * H) return "not yet";
  let n = 0;
  for (const e of file.cohort) {
    const prev = getRow<{ at: number; entities: { id: string; members: string[] }[]; balances: Record<string, number | null> }>(`${e.mint}:h2`, "t48");
    if (prev) {
      // Unread balances are retried for 2 hours after T0+48 h, then stay unknown.
      const missing = Object.keys(prev.balances).filter((a) => prev.balances[a] === null);
      if (!missing.length || Date.now() > t0 + 50 * H) continue;
      for (const a of missing) {
        try {
          prev.balances[a] = await ownerBalance(a, e.mint);
        } catch {
          /* still unknown */
        }
      }
      replaceRow(`${e.mint}:h2`, "t48", prev);
      continue;
    }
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

// ---------- per-token exposure, coverage and families ----------

/** Per-wallet coverage of a report's top-40 analysis (A2): every holder falls in exactly one bucket. */
export function walletCoverage(report: Report) {
  const c = { persons: 0, traced: 0, fundedByService: 0, funderUnknown: 0, nonPerson: 0 };
  for (const h of report.holders) {
    if (h.kind !== "person") {
      c.nonPerson++;
      continue;
    }
    c.persons++;
    if (h.fundingStatus !== "found" || !h.funding) c.funderUnknown++;
    else if (h.funding.rootKind === "service") c.fundedByService++;
    else c.traced++;
  }
  // Coverage (PREREG change 7-dic): person wallets whose first funder was found / person wallets.
  return { ...c, coverage: c.persons ? (c.traced + c.fundedByService) / c.persons : 0 };
}

export const SYNTHETIC_MIN_WALLETS = 20;
export const COVERAGE_MIN = 0.5;

/** Secondary exposure E2 and the "synthetic holder base" flag, from the engine as of T0. */
function e2(ex: ReturnType<typeof exposureAsOf>, report: Report) {
  const persons = new Set(report.holders.filter((h) => h.kind === "person").map((h) => h.address));
  const linked = new Set(ex.entities.filter((e) => e.members.length >= 2).flatMap((e) => e.members).filter((m) => persons.has(m)));
  const maxEntity = Math.max(0, ...ex.entities.map((e) => e.members.filter((m) => persons.has(m)).length));
  return { linkedShare: persons.size ? linked.size / persons.size : 0, maxEntityWallets: maxEntity, synthetic: maxEntity >= SYNTHETIC_MIN_WALLETS };
}

/**
 * A token's footprint for families: its top-40 person wallets, the funder, relays and root of each
 * (evidence dated <= T0), and the first funder one hop above each root (audit cache). Exchanges,
 * high-activity hubs and program addresses never connect tokens.
 */
export function footprint(report: Report, t0Ms: number): Set<string> {
  const out = new Set<string>();
  const t0 = t0Ms / 1000;
  const ok = (a: string) => {
    if (EXCHANGES[a]) return false;
    const k = kvGetKind(a);
    return k !== "hub" && k !== "program" && k !== "program_owned";
  };
  for (const h of report.holders) {
    if (h.kind !== "person") continue;
    out.add(h.address);
    const f = h.funding;
    if (!f || f.rootKind !== "wallet" || (f.ts ?? 0) > t0) continue;
    for (const a of f.hops) if (ok(a)) out.add(a);
    if (ok(f.root)) out.add(f.root);
    const up = kvGetFunding(f.root);
    if (up && up.status === "found" && (up.ts ?? 0) <= t0 && ok(up.funder)) out.add(up.funder);
  }
  return out;
}

function kvGetKind(a: string): string | null {
  return kvGet<{ kind: string }>("address_kind", a)?.kind ?? null;
}
function kvGetFunding(a: string): { status: string; funder: string; ts: number | null } | null {
  return kvGet<{ status: string; funder: string; ts: number | null }>("wallet_funding", a);
}

/** Connected components of tokens sharing any footprint address. Returns mint -> family id ("F1", ...). */
export function tokenFamilies(reports: Report[], t0Ms: number): Map<string, string> {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    let c = x;
    while (parent.get(c) !== r) {
      const n = parent.get(c)!;
      parent.set(c, r);
      c = n;
    }
    return r;
  };
  const owner = new Map<string, string>();
  for (const r of reports) parent.set(r.mint, r.mint);
  for (const r of reports) {
    for (const a of footprint(r, t0Ms)) {
      const o = owner.get(a);
      if (!o) owner.set(a, r.mint);
      else {
        const ra = find(o), rb = find(r.mint);
        if (ra !== rb) parent.set(ra, rb);
      }
    }
  }
  const roots = new Map<string, string[]>();
  for (const r of reports) {
    const k = find(r.mint);
    roots.set(k, [...(roots.get(k) || []), r.mint]);
  }
  // Stable ids: largest family first, then by first mint.
  const fams = [...roots.values()].sort((a, b) => b.length - a.length || a.sort()[0].localeCompare(b.sort()[0]));
  const out = new Map<string, string>();
  fams.forEach((ms, i) => ms.forEach((m) => out.set(m, `F${i + 1}`)));
  return out;
}

// ---------- results ----------

export interface TokenRow {
  mint: string;
  symbol: string;
  name: string;
  group: "cohort" | "control";
  launchpad: string;
  scanned: boolean;
  naive: number | null;
  real: number | null;
  hidden: number | null;
  coverage: number | null;
  linkedShare: number | null;
  maxEntityWallets: number | null;
  synthetic: boolean | null;
  family: string | null;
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

/**
 * Local dry run of the final-results section (Addendum 9-dic (vídeo y hilo) §3; 11-dic §0: dress rehearsal):
 * STUDY_DRY_RUN=1 copies the latest stored horizon before 7 days (1, 3 or 5) into the 7-day slot, H2's 48 h → 7 d
 * return included. Refused where the study jobs run (production has RUN_JOBS=1), so it can never publish; nothing
 * is written to the database (the copy lives only in memory).
 */
export { STUDY_DRY_RUN } from "./dryRun";
import { STUDY_DRY_RUN } from "./dryRun";
/** The horizon standing in for 7 days in a dry run (latest one with stored outcomes), else null. */
export function dryRunSource(): number | null {
  if (!STUDY_DRY_RUN || process.env.HX_DRY_SLOT === "0") return null; // HX_DRY_SLOT=0: transition rehearsal, no copy
  for (const h of [...HORIZONS].reverse()) {
    if (h === 7) continue;
    const n = (getDb().prepare("SELECT COUNT(*) AS n FROM snapshots WHERE mint LIKE '%:outcome' AND day = ?").get(`h${h}`) as { n: number }).n;
    if (n > 0) return h;
  }
  return null;
}

export function tokenRows(engine: EngineVersion = "v1"): TokenRow[] {
  return drain(tokenRowsSteps(engine));
}

// The study computation as generators (Addendum 12-dic (b) §2): the same code in the same order, with a `yield` every
// few hundred milliseconds of work. drain() runs one to the end at once (same result as before); drainAsync() gives the
// event loop back at every yield for as long as the slice took, so the background refresh never holds a web request for more than a moment.
type Steps<T> = Generator<void, T, unknown>;
export function drain<T>(g: Steps<T>): T {
  for (;;) {
    const r = g.next();
    if (r.done) return r.value;
  }
}
export async function drainAsync<T>(g: Steps<T>, slices?: { max: number; n: number }): Promise<T> {
  for (;;) {
    const t = Date.now();
    const r = g.next();
    const d = Date.now() - t;
    if (slices) { slices.max = Math.max(slices.max, d); slices.n++; }
    if (r.done) return r.value;
    // Pause as long as the slice took (at most half the CPU): waiting requests run in between.
    await new Promise<void>((res) => setTimeout(res, Math.max(5, d)));
  }
}
const CHUNK = 40;

function* tokenRowsSteps(engine: EngineVersion = "v1"): Steps<TokenRow[]> {
  const file = loadCohortFile();
  if (!file) return [];
  const t0 = Date.parse(file.t0);
  const entries = [...file.cohort, ...file.control];
  const reports = new Map<string, Report | null>();
  for (let i = 0; i < entries.length; i++) {
    reports.set(entries[i].mint, baselineReport(entries[i].mint));
    if (i % CHUNK === CHUNK - 1) yield;
  }
  const fam = tokenFamilies([...reports.values()].filter((r): r is Report => !!r), t0);
  yield;
  const dry = dryRunSource();
  const out: TokenRow[] = [];
  for (let i = 0; i < entries.length; i++) {
    out.push(rowFor(entries[i]));
    if (i % CHUNK === CHUNK - 1) yield;
  }
  return out;
  function rowFor(e: CohortEntry): TokenRow {
    const r = reports.get(e.mint) || null;
    const ex = r ? exposureAsOf(r, t0, engine) : null;
    const cov = r ? walletCoverage(r) : null;
    const sec = r && ex ? e2(ex, r) : null;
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
      // v1: the entities recorded at T0+48h. v1.1: its own entities (a subset of v1's members, so the
      // recorded balances cover them; a member without a recorded balance is unknown).
      const ents = engine === "v1" ? h2.entities : (ex?.entities || []).filter((x) => x.members.length >= 2).map((x) => ({ id: x.id, members: x.members }));
      h2Flag = h2FlagFor(ents, t0Balance(e.mint, ents.flatMap((x) => x.members), r), h2.balances);
    }
    if (dry !== null) {
      // Local dry run only: the latest stored horizon stands in for the 7-day one.
      ret.d7 = ret[`d${dry}`];
      dead.d7 = dead[`d${dry}`];
    }
    const o7 = getRow<OutcomeRow>(`${e.mint}:outcome`, dry !== null ? `h${dry}` : "h7");
    const p48 = getRow<{ price: number | null }>(`${e.mint}:p48`, "t48");
    const ret48to7 = o7?.price.price && p48?.price ? o7.price.price / p48.price - 1 : null;
    return {
      mint: e.mint, symbol: e.symbol, name: e.name, group: e.group, launchpad: e.launchpad, scanned: !!r,
      naive: ex?.metrics.naiveTop10 ?? null, real: ex?.metrics.realTop10 ?? null, hidden: ex?.metrics.hiddenConcentration ?? null,
      coverage: cov ? cov.coverage : null,
      linkedShare: sec ? sec.linkedShare : null, maxEntityWallets: sec ? sec.maxEntityWallets : null, synthetic: sec ? sec.synthetic : null,
      family: fam.get(e.mint) ?? null,
      bigSpread: ex ? ex.entities.some((x) => x.pct >= 10 && x.members.length >= 3) : null,
      ret, dead, h2Flag, ret48to7,
    };
  }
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

// ---------- tests ----------

type Row = TokenRow;

function quintiles(rows: Row[]): Map<string, number> {
  const sorted = [...rows].sort((a, b) => a.hidden! - b.hidden! || a.naive! - b.naive!);
  return new Map(sorted.map((r, i) => [r.mint, Math.min(4, Math.floor((i * 5) / Math.max(1, sorted.length))) + 1]));
}

/** H1 (Spearman + Fisher Q5 vs Q1) and H2 (Mann–Whitney) exactly as registered, on a subset. */
function registeredTests(scanned: Row[]) {
  const quint = quintiles(scanned);
  const with7 = scanned.filter((r) => r.ret.d7 !== null);
  const spear = spearmanNegative(with7.map((r) => r.hidden!), with7.map((r) => r.ret.d7!));
  const q5 = scanned.filter((r) => quint.get(r.mint) === 5 && r.dead.d7 !== null);
  const q1 = scanned.filter((r) => quint.get(r.mint) === 1 && r.dead.d7 !== null);
  const fisher = q5.length && q1.length ? fisherGreater(q5.filter((r) => r.dead.d7).length, q5.length, q1.filter((r) => r.dead.d7).length, q1.length) : NaN;
  const h2rows = scanned.filter((r) => r.h2Flag !== null && r.ret48to7 !== null);
  const flagged = h2rows.filter((r) => r.h2Flag).map((r) => r.ret48to7!);
  const notFlagged = h2rows.filter((r) => !r.h2Flag).map((r) => r.ret48to7!);
  const mw = mannWhitneyLess(flagged, notFlagged);
  const adj = holm([spear.p, fisher, mw.p]);
  // Sensitivity (Addendum 10-dic §1.1, not in the Holm family): Fisher with ties never split —
  // bottom = hidden concentration <= 20th percentile, top = > 80th percentile.
  const hv = scanned.map((r) => r.hidden!).sort((a, b) => a - b);
  const p20 = quantile(hv, 0.2), p80 = quantile(hv, 0.8);
  const low = scanned.filter((r) => r.hidden! <= p20 && r.dead.d7 !== null);
  const high = scanned.filter((r) => r.hidden! > p80 && r.dead.d7 !== null);
  const fisherTies = low.length && high.length ? fisherGreater(high.filter((r) => r.dead.d7).length, high.length, low.filter((r) => r.dead.d7).length, low.length) : NaN;
  return {
    n: scanned.length,
    h1FisherTies: { p: fisherTies, cutLow: p20, cutHigh: p80, top: { deaths: high.filter((r) => r.dead.d7).length, n: high.length }, bottom: { deaths: low.filter((r) => r.dead.d7).length, n: low.length } },
    h1Spearman: { ...spear, pHolm: adj[0] },
    h1Fisher: { p: fisher, pHolm: adj[1], q5: { deaths: q5.filter((r) => r.dead.d7).length, n: q5.length }, q1: { deaths: q1.filter((r) => r.dead.d7).length, n: q1.length } },
    h2MannWhitney: { ...mw, pHolm: adj[2], medianFlagged: median(flagged), medianNotFlagged: median(notFlagged) },
  };
}

/** H3 (secondary, own Holm family): synthetic holder base → more 7-day deaths, worse 7-day return. */
function h3Tests(scanned: Row[]) {
  const known = scanned.filter((r) => r.synthetic !== null && r.dead.d7 !== null);
  const fl = known.filter((r) => r.synthetic);
  const nf = known.filter((r) => !r.synthetic);
  const fisher = fl.length && nf.length ? fisherGreater(fl.filter((r) => r.dead.d7).length, fl.length, nf.filter((r) => r.dead.d7).length, nf.length) : NaN;
  const rf = fl.map((r) => r.ret.d7).filter((x): x is number => x !== null);
  const rn = nf.map((r) => r.ret.d7).filter((x): x is number => x !== null);
  const mw = mannWhitneyLess(rf, rn);
  const adj = holm([fisher, mw.p]);
  return {
    fisher: { p: fisher, pHolm: adj[0], flagged: { deaths: fl.filter((r) => r.dead.d7).length, n: fl.length }, notFlagged: { deaths: nf.filter((r) => r.dead.d7).length, n: nf.length } },
    mannWhitney: { ...mw, pHolm: adj[1], medianFlagged: median(rf), medianNotFlagged: median(rn) },
  };
}

/** One observation per family: medians of members (a binary outcome counts as 1 when the median >= 0.5). */
function familyRows(rows: Row[]): Row[] {
  const by = new Map<string, Row[]>();
  for (const r of rows) by.set(r.family || r.mint, [...(by.get(r.family || r.mint) || []), r]);
  const med = (xs: (number | null)[]) => median(xs.filter((x): x is number => x !== null));
  const medBool = (xs: (boolean | null)[]) => {
    const k = xs.filter((x): x is boolean => x !== null);
    return k.length ? median(k.map((x) => (x ? 1 : 0)))! >= 0.5 : null;
  };
  return [...by.entries()].map(([fam, rs]) => ({
    ...rs[0],
    mint: fam,
    symbol: rs.map((r) => r.symbol).join(","),
    hidden: med(rs.map((r) => r.hidden)),
    naive: med(rs.map((r) => r.naive)),
    linkedShare: med(rs.map((r) => r.linkedShare)),
    synthetic: medBool(rs.map((r) => r.synthetic)),
    h2Flag: medBool(rs.map((r) => r.h2Flag)),
    ret48to7: med(rs.map((r) => r.ret48to7)),
    ret: Object.fromEntries(HORIZONS.map((h) => [`d${h}`, med(rs.map((r) => r.ret[`d${h}`]))])),
    dead: Object.fromEntries(HORIZONS.map((h) => [`d${h}`, medBool(rs.map((r) => r.dead[`d${h}`]))])),
  }));
}

/** Cluster bootstrap (families resampled with replacement) of the H1–H3 effect sizes, 95 % percentile CI. */
function* clusterBootstrapSteps(rows: Row[], reps = 2000, seed = 20261207) {
  const fams = new Map<string, Row[]>();
  for (const r of rows) fams.set(r.family || r.mint, [...(fams.get(r.family || r.mint) || []), r]);
  const groups = [...fams.values()];
  const rand = rng(seed);
  const stats = { rho: [] as number[], h2diff: [] as number[], h3deathDiff: [] as number[], h3retDiff: [] as number[] };
  const diffMed = (a: number[], b: number[]) => (a.length && b.length ? median(a)! - median(b)! : NaN);
  for (let i = 0; i < reps; i++) {
    const sample: Row[] = [];
    for (let j = 0; j < groups.length; j++) sample.push(...groups[Math.floor(rand() * groups.length)]);
    const w7 = sample.filter((r) => r.ret.d7 !== null && r.hidden !== null);
    if (w7.length >= 4) stats.rho.push(spearmanNegative(w7.map((r) => r.hidden!), w7.map((r) => r.ret.d7!)).rho);
    const h2 = sample.filter((r) => r.h2Flag !== null && r.ret48to7 !== null);
    stats.h2diff.push(diffMed(h2.filter((r) => r.h2Flag).map((r) => r.ret48to7!), h2.filter((r) => !r.h2Flag).map((r) => r.ret48to7!)));
    const k = sample.filter((r) => r.synthetic !== null && r.dead.d7 !== null);
    const fl = k.filter((r) => r.synthetic), nf = k.filter((r) => !r.synthetic);
    if (fl.length && nf.length) stats.h3deathDiff.push(fl.filter((r) => r.dead.d7).length / fl.length - nf.filter((r) => r.dead.d7).length / nf.length);
    stats.h3retDiff.push(diffMed(fl.map((r) => r.ret.d7).filter((x): x is number => x !== null), nf.map((r) => r.ret.d7).filter((x): x is number => x !== null)));
    if (i % 250 === 249) yield;
  }
  const ci = (xs: number[]) => {
    const v = xs.filter(Number.isFinite).sort((a, b) => a - b);
    return v.length ? { lo: v[Math.floor(0.025 * v.length)], hi: v[Math.ceil(0.975 * v.length) - 1], n: v.length } : null;
  };
  return { families: groups.length, reps, rho: ci(stats.rho), h2MedianDiff: ci(stats.h2diff), h3DeathRateDiff: ci(stats.h3deathDiff), h3MedianReturnDiff: ci(stats.h3retDiff) };
}

export const LAUNCHPAD_MIN_N = 20;

export function computeStudy(engineVersion: EngineVersion = "v1") {
  return drain(computeStudySteps(engineVersion));
}

function* computeStudySteps(engineVersion: EngineVersion = "v1") {
  const file = loadCohortFile();
  const rows = yield* tokenRowsSteps(engineVersion);
  const cohort = rows.filter((r) => r.group === "cohort");
  const control = rows.filter((r) => r.group === "control");
  const scanned = cohort.filter((r) => r.hidden !== null);
  const covered = scanned.filter((r) => (r.coverage ?? 0) >= COVERAGE_MIN);
  const hiddenVals = scanned.map((r) => r.hidden!);
  const quint = quintiles(scanned);
  const sorted = [...scanned].sort((a, b) => a.hidden! - b.hidden! || a.naive! - b.naive!);

  // Tie-safe groups of hidden concentration (Addendum 10-dic §1.1): ties never split, so all tokens with no hidden
  // concentration form one group. Descriptive; the registered Fisher test keeps its rank quintiles (PREREG §4).
  const hGroups = valueGroups(scanned, (r) => r.hidden!, 5, "G");
  function* horizonSteps(h: number) {
    const k = `d${h}`;
    const groups = hGroups.map((g) => {
      const deadKnown = g.rows.filter((r) => r.dead[k] !== null);
      return { label: g.label, n: g.rows.length, valueRange: g.range, medianReturn: bootstrapMedian(g.rows.map((r) => r.ret[k]).filter((x): x is number => x !== null)), deaths: deadKnown.filter((r) => r.dead[k]).length, deathN: deadKnown.length };
    });
    yield;
    const quintRows = [1, 2, 3, 4, 5].map((qq) => {
      const rs = sorted.filter((r) => quint.get(r.mint) === qq);
      const rets = rs.map((r) => r.ret[k]).filter((x): x is number => x !== null);
      const deadKnown = rs.filter((r) => r.dead[k] !== null);
      return { quintile: qq, n: rs.length, hiddenRange: rs.length ? [rs[0].hidden!, rs[rs.length - 1].hidden!] : null, medianReturn: bootstrapMedian(rets), deaths: deadKnown.filter((r) => r.dead[k]).length, deathN: deadKnown.length };
    });
    yield;
    const bySyn = [true, false].map((flag) => {
      const rs = scanned.filter((r) => r.synthetic === flag);
      const deadKnown = rs.filter((r) => r.dead[k] !== null);
      return { synthetic: flag, n: rs.length, medianReturn: bootstrapMedian(rs.map((r) => r.ret[k]).filter((x): x is number => x !== null)), deaths: deadKnown.filter((r) => r.dead[k]).length, deathN: deadKnown.length };
    });
    yield;
    const ctl = control.map((r) => r.ret[k]).filter((x): x is number => x !== null);
    return { h, ready: rows.some((r) => r.dead[k] !== null), quintiles: quintRows, groups, synthetic: bySyn, control: { medianReturn: bootstrapMedian(ctl), deaths: control.filter((r) => r.dead[k]).length, n: control.filter((r) => r.dead[k] !== null).length } };
  }
  type HorizonValue = ReturnType<typeof horizonSteps> extends Generator<void, infer V, unknown> ? V : never;
  const byHorizon: HorizonValue[] = [];
  for (const h of HORIZONS) {
    byHorizon.push(yield* horizonSteps(h));
    yield;
  }

  const pads = [...new Set(cohort.map((r) => r.launchpad))].map((p) => {
    const all = cohort.filter((r) => r.launchpad === p);
    const rs = scanned.filter((r) => r.launchpad === p);
    const enough = rs.length >= LAUNCHPAD_MIN_N;
    return {
      launchpad: p, inCohort: all.length, n: rs.length, enough,
      medianHidden: enough ? median(rs.map((r) => r.hidden!)) : null,
      medianLinkedShare: enough ? median(rs.map((r) => r.linkedShare!)) : null,
      pctSynthetic: enough ? (100 * rs.filter((r) => r.synthetic).length) / rs.length : null,
      pctBigSpread: enough ? (100 * rs.filter((r) => r.bigSpread).length) / rs.length : null,
    };
  }).sort((a, b) => Number(b.enough) - Number(a.enough) || b.n - a.n);

  const famRows = familyRows(scanned);
  const famSizes = new Map<string, number>();
  for (const r of scanned) if (r.family) famSizes.set(r.family, (famSizes.get(r.family) || 0) + 1);
  const sizes = [...famSizes.values()].sort((a, b) => b - a);
  yield;
  const tests = registeredTests(scanned);
  yield;
  const testsCoverage50 = registeredTests(covered);
  yield;
  const h3 = h3Tests(scanned);
  const h3Coverage50 = h3Tests(covered);
  yield;
  const famRegistered = registeredTests(famRows);
  const famH3 = h3Tests(famRows);
  yield;
  const cluster = yield* clusterBootstrapSteps(scanned);

  return {
    t0: file?.t0 ?? null,
    engine: engineVersion === "v1" ? { version: "v1", commit: "4b3983a", role: "registered" } : { version: engineVersion, commit: null, role: engineVersion === "v1.2" ? "robustness and product engine (PREREG 8-dic, after the 1-day table)" : "robustness (PREREG 8-dic)" },
    n: { cohort: cohort.length, control: control.length, scanned: scanned.length, covered: covered.length },
    headline: {
      medianHidden: bootstrapMedian(hiddenVals),
      pctWithHidden: scanned.length ? (100 * scanned.filter((r) => r.hidden! > 0).length) / scanned.length : null,
      pctBigSpread: scanned.length ? (100 * scanned.filter((r) => r.bigSpread).length) / scanned.length : null,
      synthetic: scanned.filter((r) => r.synthetic).length,
      medianLinkedShare: median(scanned.map((r) => r.linkedShare!)),
      meanCoverage: scanned.length ? scanned.reduce((s, r) => s + (r.coverage ?? 0), 0) / scanned.length : null,
    },
    distribution: hiddenVals,
    launchpads: pads,
    families: {
      count: famSizes.size,
      multiTokenFamilies: sizes.filter((x) => x >= 2).length,
      tokensInMultiTokenFamilies: sizes.filter((x) => x >= 2).reduce((a, b) => a + b, 0),
      sizes,
    },
    horizons: byHorizon,
    tests,
    testsCoverage50,
    h3,
    h3Coverage50,
    robustness: {
      familyLevel: { registered: famRegistered, h3: famH3, n: famRows.length },
      clusterBootstrap: cluster,
    },
    rows,
  };
}

/**
 * Process-wide caches (Addendum 11-dic §0). Next.js bundles this module more than once: the jobs tick (loaded from
 * instrumentation), the route handlers (API, OG cards) and the pages each get their own copy, so a module-level
 * Map refreshed by the tick was never seen by /report, which kept the value computed at its first request
 * (10 Dec, before the 3-day outcome). The caches live on globalThis, shared by every copy in the process.
 */
type StudyValue = ReturnType<typeof computeStudy>;
type StudyCaches = {
  study: Map<EngineVersion, { at: number; key: string; value: StudyValue }>;
  exploratory: { at: number; key: string; value: ReturnType<typeof computeExploratory> } | null;
  key: string;
  /** Last time the refresher looked at the data (jobs tick); readers trust the cache while it keeps looking. */
  checkedAt?: number;
  refreshing?: boolean;
};
function caches(): StudyCaches {
  const g = globalThis as unknown as { __hxStudyCaches?: StudyCaches };
  if (!g.__hxStudyCaches) g.__hxStudyCaches = { study: new Map(), exploratory: null, key: "" };
  return g.__hxStudyCaches;
}
/** Cheap fingerprint of the stored study data: changes whenever a snapshot, outcome or H2 row is added. */
export function studyDataKey(): string {
  return snapshotFingerprint();
}
/**
 * Readers serve the cached value while the refresher keeps checking the data (it recomputes in the background when the
 * data changes). They recompute inline only without a value, or when the cache is out of date and no refresher has
 * looked for this long (jobs off, e.g. a local clone).
 */
const READER_MAX_AGE_MS = 2 * 60 * 60_000;
const fresh = (c: { at: number; key: string } | null | undefined) =>
  !!c && (c.key === studyDataKey() || Date.now() - Math.max(c.at, caches().checkedAt ?? 0) < READER_MAX_AGE_MS);

/**
 * computeStudy() takes seconds (it re-runs the engine on every baseline report), so requests never wait
 * for it once a value exists: the jobs tick recomputes (refreshStudyCaches, right after it writes snapshots and
 * outcomes) and pages serve the cached result (Addendum 9-dic §2).
 * Each computed value is also stored in SQLite with the fingerprint of the data it came from (11-dic (d) §2,
 * (e) §1). After a restart a stored value is used only if that fingerprint is still the current one: a value
 * older than the latest snapshot or outcome is never served, it is recomputed.
 */
function warmAll() {
  const g = globalThis as unknown as { __hxStudyWarmed?: boolean };
  if (g.__hxStudyWarmed) return;
  g.__hxStudyWarmed = true;
  const C = caches();
  const key = studyDataKey();
  const now = Date.now();
  let all = true;
  for (const e of ["v1", "v1.1", "v1.2"] as EngineVersion[]) {
    const v = readStored<StudyValue>(`study-${e}`, key);
    if (v && !C.study.has(e)) C.study.set(e, { at: now, key, value: v });
    all &&= !!v;
  }
  const ex = readStored<ReturnType<typeof computeExploratory>>("exploratory", key);
  if (ex && !C.exploratory) C.exploratory = { at: now, key, value: ex };
  if (all && ex && !C.key) C.key = key;
}

export function cachedStudy(engine: EngineVersion = "v1") {
  warmAll();
  const c = caches().study.get(engine);
  if (c && fresh(c)) return c.value;
  const key = studyDataKey();
  const value = computeStudy(engine);
  const entry = { at: Date.now(), key, value };
  caches().study.set(engine, entry);
  writeStored(`study-${engine}`, key, value);
  return value;
}

/**
 * Recompute study + exploratory when the stored data changed (its fingerprint), never on a timer (Addendum 12-dic (b)
 * §2: the hourly recompute held web requests for ~15 s). Called by the jobs tick. The work runs in slices that give the
 * event loop back (drainAsync), so pages keep being served from the previous values while it runs; the new values
 * replace them at the end. One refresh at a time.
 */
export async function refreshStudyCaches(log: (s: string) => void = () => {}): Promise<void> {
  warmAll();
  const C = caches();
  C.checkedAt = Date.now();
  const key = studyDataKey();
  if (key === C.key || C.refreshing) return;
  C.refreshing = true;
  const t = Date.now();
  const slices = { max: 0, n: 0 };
  try {
    const study = new Map<EngineVersion, StudyValue>();
    for (const e of ["v1", "v1.1", "v1.2"] as EngineVersion[]) study.set(e, await drainAsync(computeStudySteps(e), slices));
    const ex = await drainAsync(exploratorySteps(), slices);
    // Rows that arrived during the refresh are picked up by the next one (the key read before computing is kept).
    for (const [e, value] of study) {
      C.study.set(e, { at: Date.now(), key, value });
      writeStored(`study-${e}`, key, value);
    }
    C.exploratory = { at: Date.now(), key, value: ex };
    writeStored("exploratory", key, ex);
    C.key = key;
    C.checkedAt = Date.now();
    log(`study caches recomputed in ${Date.now() - t} ms (${slices.n} slices, longest ${slices.max} ms)`);
  } finally {
    C.refreshing = false;
  }
}

// ---- Exploratory plan (docs/EXPLORATORY.md, 2026-12-08, written after the 1-day results) ----
const two = (p1: number, p2: number) => (Number.isFinite(p1) && Number.isFinite(p2) ? Math.min(1, 2 * Math.min(p1, p2)) : NaN);
function spearman2(x: number[], y: number[]) {
  const neg = spearmanNegative(x, y);
  const pos = spearmanNegative(x, y.map((v) => -v));
  return { rho: neg.rho, n: neg.n, p: two(neg.p, pos.p) };
}
function fisher2(a: number, nA: number, b: number, nB: number) {
  return nA && nB ? two(fisherGreater(a, nA, b, nB), fisherGreater(b, nB, a, nA)) : NaN;
}
function mw2(A: number[], B: number[]) {
  const l = mannWhitneyLess(A, B), g = mannWhitneyLess(B, A);
  return { nA: A.length, nB: B.length, p: two(l.p, g.p), medianA: median(A), medianB: median(B) };
}
/** Sorted split into k groups: positions floor((i-1)N/k) .. floor(iN/k)-1, ties broken by mint. */
/**
 * Groups rows by value without ever splitting a tie (Addendum 10-dic §1.1, replaces the positional split of
 * EXPLORATORY.md): k groups by quantile cut points; equal values share a group; empty groups are dropped and
 * keep their original number in the label (e.g. D1, D3, …).
 */
function valueGroups<T>(rows: T[], key: (r: T) => number, k: number, prefix: string): { label: string; rows: T[]; range: [number, number] }[] {
  const g = tieSafeGroups(rows.map(key), k);
  return Array.from({ length: k }, (_, i) => rows.filter((_, j) => g[j] === i))
    .map((rs, i) => ({ label: `${prefix}${i + 1}`, rows: rs, range: [Math.min(...rs.map(key)), Math.max(...rs.map(key))] as [number, number] }))
    .filter((x) => x.rows.length > 0);
}

/** E2: >= 20 person wallets of the T0 CoinGecko top 40 within +-1 % of the modal balance. */
export function uniformBalances(mint: string, report: Report | null): { count: number; flag: boolean } | null {
  const file = loadCohortFile();
  if (!file) return null;
  const snap = getRow<{ top: { address: string; amount: number }[] }>(mint, file.t0.slice(0, 10));
  if (!snap?.top?.length) return null;
  const nonPerson = new Set((report?.holders || []).filter((h) => h.kind !== "person").map((h) => h.address));
  const xs = snap.top.slice(0, 40).filter((t) => !nonPerson.has(t.address) && !EXCHANGES[t.address] && t.amount > 0).map((t) => t.amount);
  let best = 0;
  for (const b of xs) best = Math.max(best, xs.filter((x) => Math.abs(x - b) <= 0.01 * b).length);
  return { count: best, flag: best >= 20 };
}

/** E3: share of top-40 person wallets with no DEX buys per CoinGecko PnL (no record, or 0 buys). */
export function noDexBuyShare(report: Report): number | null {
  const ps = report.holders.filter((h) => h.kind === "person" && h.source === "coingecko").slice(0, 40);
  return ps.length ? ps.filter((h) => !h.pnl || !h.pnl.buys).length / ps.length : null;
}

export function computeExploratory() {
  return drain(exploratorySteps());
}

function* exploratorySteps() {
  const v1 = (yield* tokenRowsSteps("v1")).filter((r) => r.group === "cohort" && r.scanned);
  const v12 = new Map((yield* tokenRowsSteps("v1.2")).map((r) => [r.mint, r]));
  const withRep = (r: TokenRow) => {
    const rep = baselineReport(r.mint);
    return { ...r, uniform: uniformBalances(r.mint, rep), noBuyShare: rep ? noDexBuyShare(rep) : null, synthetic12: v12.get(r.mint)?.synthetic ?? null };
  };
  const rows: ReturnType<typeof withRep>[] = [];
  for (let i = 0; i < v1.length; i++) {
    rows.push(withRep(v1[i]));
    if (i % CHUNK === CHUNK - 1) yield;
  }
  const dead = (rs: typeof rows, h = 7) => ({ deaths: rs.filter((r) => r.dead[`d${h}`]).length, known: rs.filter((r) => r.dead[`d${h}`] !== null).length, n: rs.length });
  const ready = rows.some((r) => r.dead.d7 !== null);
  const descr = (groups: { label: string; rows: typeof rows; stat: number | null }[]) =>
    groups.map((g) => ({ label: g.label, n: g.rows.length, stat: g.stat, d1: dead(g.rows, 1), d3: dead(g.rows, 3), d5: dead(g.rows, 5), d7: dead(g.rows, 7) }));
  // E1
  const e1rows = rows.filter((r) => r.naive !== null);
  const dec = valueGroups(e1rows, (r) => r.naive!, 10, "D");
  const k7 = (rs: typeof rows) => rs.filter((r) => r.dead.d7 !== null);
  const e1a = spearman2(k7(e1rows).map((r) => r.naive!), k7(e1rows).map((r) => (r.dead.d7 ? 1 : 0)));
  const decTop = dec[dec.length - 1]?.rows ?? [], decBottom = dec[0]?.rows ?? [];
  const e1b = fisher2(dead(decTop).deaths, dead(decTop).known, dead(decBottom).deaths, dead(decBottom).known);
  // E2
  const e2rows = rows.filter((r) => r.uniform);
  const e2f = e2rows.filter((r) => r.uniform!.flag), e2n = e2rows.filter((r) => !r.uniform!.flag);
  const e2a = fisher2(dead(e2f).deaths, dead(e2f).known, dead(e2n).deaths, dead(e2n).known);
  const r7 = (rs: typeof rows) => rs.map((r) => r.ret.d7).filter((x): x is number => x !== null);
  const e2b = mw2(r7(e2f), r7(e2n));
  // E3
  const e3rows = rows.filter((r) => r.noBuyShare !== null);
  const ter = valueGroups(e3rows, (r) => r.noBuyShare!, 3, "T");
  const e3a = spearman2(k7(e3rows).map((r) => r.noBuyShare!), k7(e3rows).map((r) => (r.dead.d7 ? 1 : 0)));
  const terTop = ter[ter.length - 1]?.rows ?? [], terBottom = ter[0]?.rows ?? [];
  const e3b = fisher2(dead(terTop).deaths, dead(terTop).known, dead(terBottom).deaths, dead(terBottom).known);
  // E4
  const e4rows = rows.filter((r) => r.synthetic12 !== null);
  const s4 = e4rows.filter((r) => r.synthetic12), n4 = e4rows.filter((r) => !r.synthetic12);
  const e4a = fisher2(dead(s4).deaths, dead(s4).known, dead(n4).deaths, dead(n4).known);
  const e4b = mw2(r7(s4), r7(n4));
  yield;
  const raw = [e1a.p, e1b, e2a, e2b.p, e3a.p, e3b, e4a, e4b.p];
  const adj = ready ? holm(raw.map((p) => (Number.isFinite(p) ? p : 1))) : raw.map(() => NaN);
  const t = (id: string, label: string, p: number, i: number, extra: Record<string, unknown> = {}) => ({ id, label, p: ready ? p : NaN, pHolm: adj[i], ...extra });
  return {
    ready,
    n: rows.length,
    e1: { deciles: descr(dec.map((d) => ({ label: d.label, rows: d.rows, stat: median(d.rows.map((r) => r.naive!)) }))) },
    e2: { flagged: e2f.length, notFlagged: e2n.length, groups: descr([{ label: "uniform balances", rows: e2f, stat: null }, { label: "not uniform", rows: e2n, stat: null }]), median7: { flagged: bootstrapMedian(r7(e2f)), notFlagged: bootstrapMedian(r7(e2n)) } },
    e3: { terciles: descr(ter.map((d) => ({ label: d.label, rows: d.rows, stat: median(d.rows.map((r) => r.noBuyShare!)) }))) },
    e4: { synthetic: s4.length, notSynthetic: n4.length, groups: descr([{ label: "synthetic (v1.2)", rows: s4, stat: null }, { label: "not synthetic", rows: n4, stat: null }]), median7: { synthetic: bootstrapMedian(r7(s4)), notSynthetic: bootstrapMedian(r7(n4)) } },
    tests: [
      t("E1a", "Spearman: naive top-10 vs death at 7 d", e1a.p, 0, { rho: e1a.rho, n: e1a.n }),
      t("E1b", "Fisher: deaths, top vs bottom decile of naive top-10", e1b, 1),
      t("E2a", "Fisher: deaths, uniform balances vs not", e2a, 2),
      t("E2b", "Mann–Whitney: 7-day return, uniform balances vs not", e2b.p, 3, { nA: e2b.nA, nB: e2b.nB }),
      t("E3a", "Spearman: share with no DEX buys vs death at 7 d", e3a.p, 4, { rho: e3a.rho, n: e3a.n }),
      t("E3b", "Fisher: deaths, top vs bottom tercile of no-DEX-buy share", e3b, 5),
      t("E4a", "Fisher: deaths, synthetic (v1.2) vs not", e4a, 6),
      t("E4b", "Mann–Whitney: 7-day return, synthetic (v1.2) vs not", e4b.p, 7, { nA: e4b.nA, nB: e4b.nB }),
    ],
  };
}

export function cachedExploratory() {
  const C = caches();
  warmAll();
  const c = C.exploratory;
  if (c && fresh(c)) return c.value;
  const key = studyDataKey();
  C.exploratory = { at: Date.now(), key, value: computeExploratory() };
  writeStored("exploratory", key, C.exploratory.value);
  return C.exploratory.value;
}
