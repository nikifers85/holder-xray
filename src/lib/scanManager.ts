import { getDb, utcDay } from "./db";
import { loadReport, RPC_TOP100_MAX_HOLDERS, scanToken, type Report } from "./scan";
import { rpcMode } from "./solana";
import { creditsLeftToday, EXTEND_COST_CREDITS, EXTEND_MIN_LEFT } from "./budget";

// In-process scan jobs: one per mint at a time; late joiners get the same progress stream.
// New scans are capped per IP and globally per day; past the cap the cached report is served.

export interface ScanJob {
  mint: string;
  steps: { step: string; detail: string; at: number }[];
  done: boolean;
  error: string | null;
  listeners: Set<(e: { step: string; detail: string }) => void>;
}

const jobs = new Map<string, ScanJob>();
const PER_IP_DAILY = Number(process.env.SCANS_PER_IP_DAY || 12);
const GLOBAL_DAILY = Number(process.env.SCANS_GLOBAL_DAY || 400);
export const FRESH_MS = 14 * 24 * 3600_000; // a stored scan is served for 14 days before a plain scan request runs again (12-dic (c) §3.1)

export function getJob(mint: string) {
  return jobs.get(mint) || null;
}

function quota(who: string): { ok: boolean; reason?: string } {
  const d = getDb();
  const day = utcDay();
  const mine = d.prepare("SELECT scans FROM scan_quota WHERE day = ? AND who = ?").get(day, who) as { scans: number } | undefined;
  const all = d.prepare("SELECT COALESCE(SUM(scans),0) AS n FROM scan_quota WHERE day = ?").get(day) as { n: number };
  if ((mine?.scans || 0) >= PER_IP_DAILY) return { ok: false, reason: "daily scan limit for your address reached" };
  if (Number(all.n) >= GLOBAL_DAILY) return { ok: false, reason: "daily scan limit of the app reached" };
  return { ok: true };
}

function bump(who: string) {
  getDb().prepare("INSERT INTO scan_quota (day, who, scans) VALUES (?, ?, 1) ON CONFLICT(day, who) DO UPDATE SET scans = scans + 1").run(utcDay(), who);
}

export type StartResult =
  | { status: "cached"; report: Report }
  | { status: "running"; job: ScanJob }
  | { status: "limited"; reason: string; report: Report | null };

/** Whether a stored report may be extended to ranks 41-100 now (11-dic (e) §2). */
export function extendOffer(r: Report | null): { available: boolean; reason?: string; analysed: number; holders: number | null } {
  const analysed = r?.holders.length ?? 0;
  const holders = r?.market.holderCount ?? null;
  if (!r) return { available: false, analysed, holders };
  if (analysed > 40) return { available: false, reason: "already extended", analysed, holders };
  if (holders === null || holders <= 40) return { available: false, reason: "no holders beyond the top 40", analysed, holders };
  if (holders > RPC_TOP100_MAX_HOLDERS) return { available: false, reason: "too many holders to read from chain", analysed, holders };
  if (rpcMode() !== "helius") return { available: false, reason: "needs the RPC key on the server", analysed, holders };
  if (creditsLeftToday() - EXTEND_COST_CREDITS < EXTEND_MIN_LEFT) return { available: false, reason: "daily RPC budget too low today", analysed, holders };
  return { available: true, analysed, holders };
}

export function startScan(mint: string, who: string, force = false, extend = false): StartResult {
  const existing = loadReport(mint);
  if (extend) {
    const o = extendOffer(existing);
    if (!o.available) return { status: "limited", reason: o.reason || "not available", report: existing };
    force = true;
  }
  // A report whose funding trace was paused by the RPC budget is not fresh: it may be rescanned.
  const complete = !existing?.coverage.fundingPaused;
  if (existing && complete && !force && Date.now() - existing.generatedAt < FRESH_MS) return { status: "cached", report: existing };
  const running = jobs.get(mint);
  if (running && !running.done) return { status: "running", job: running };
  const q = quota(who);
  if (!q.ok) return { status: "limited", reason: q.reason!, report: existing };
  bump(who);
  const job: ScanJob = { mint, steps: [], done: false, error: null, listeners: new Set() };
  jobs.set(mint, job);
  const emit = (step: string, detail = "") => {
    job.steps.push({ step, detail, at: Date.now() });
    for (const l of job.listeners) l({ step, detail });
  };
  // On-demand scans read the top 40, as the study does; ranks 41-100 only when the visitor asks (extend).
  scanToken(mint, emit, { priority: "visitor", maxHolders: extend ? 100 : 40 })
    .then(() => {
      job.done = true;
      emit("done", "ready");
    })
    .catch((e: Error) => {
      job.done = true;
      job.error = e.message.slice(0, 300);
      emit("error", job.error);
    })
    .finally(() => setTimeout(() => jobs.delete(mint), 10 * 60_000));
  return { status: "running", job };
}
