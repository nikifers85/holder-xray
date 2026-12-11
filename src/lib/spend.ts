import { AsyncLocalStorage } from "node:async_hooks";
import { getDb, heliusCreditsToday, utcDay } from "./db";
import { HELIUS_DAILY_CAP } from "./caps";

// Who spends the day's Helius credits (Addendum 11-dic (e) §6): calls made inside the job tick count as "jobs",
// every other call (scans, Deep X-ray, extensions asked for by a visitor) as "visitors". Calls made before this
// split existed are reported as "untracked". One log line when the day's spend passes 50 % and one at 90 %.

// On globalThis: Next.js bundles this file several times, and the job tick and the RPC layer must share one store.
const G = globalThis as unknown as { __hxJobCtx?: AsyncLocalStorage<true> };
const jobCtx = (G.__hxJobCtx ??= new AsyncLocalStorage<true>());

/** Runs fn with every RPC call inside it (across awaits) counted as spent by the jobs. */
export const runAsJob = <T>(fn: () => Promise<T>): Promise<T> => jobCtx.run(true, fn);
export const inJob = () => jobCtx.getStore() === true;

export const SPEND_ALERTS = [50, 90] as const;

export function recordSpend(credits: number, weights: Record<string, number>, log: (s: string) => void = (s) => console.log(s)): void {
  const d = getDb();
  const day = utcDay();
  d.prepare(
    `INSERT INTO credit_split (day, who, credits) VALUES (?, ?, ?)
     ON CONFLICT(day, who) DO UPDATE SET credits = credits + excluded.credits`,
  ).run(day, inJob() ? "jobs" : "visitors", credits);
  const total = heliusCreditsToday(weights);
  for (const pct of SPEND_ALERTS) {
    if (total < (pct / 100) * HELIUS_DAILY_CAP) continue;
    const first = d.prepare("INSERT INTO job_runs (job, day, started_at, status) VALUES (?, ?, ?, 'done') ON CONFLICT(job, day) DO NOTHING").run(`spend${pct}`, day, Date.now());
    if (Number(first.changes) !== 1) continue;
    const s = spendSplit(weights);
    log(
      `[budget] ${new Date().toISOString()} Helius spend today passed ${pct}% of the daily cap: ${s.total.toLocaleString("en-US")} of ${HELIUS_DAILY_CAP.toLocaleString("en-US")} credits ` +
        `(jobs ${s.jobs.toLocaleString("en-US")}, visitors ${s.visitors.toLocaleString("en-US")}${s.untracked ? `, before the split was tracked ${s.untracked.toLocaleString("en-US")}` : ""})`,
    );
  }
}

export function spendSplit(weights: Record<string, number>, day = utcDay()) {
  const rows = getDb().prepare("SELECT who, credits FROM credit_split WHERE day = ?").all(day) as { who: string; credits: number }[];
  const of = (w: string) => Number(rows.find((r) => r.who === w)?.credits ?? 0);
  const total = day === utcDay() ? heliusCreditsToday(weights) : of("jobs") + of("visitors");
  const jobs = of("jobs"), visitors = of("visitors");
  return { total, jobs, visitors, untracked: Math.max(0, total - jobs - visitors) };
}
