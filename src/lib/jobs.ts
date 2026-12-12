import { getDb, utcDay } from "./db";
import { backgroundLimit, canSpend, finalOutcomeAt, HELIUS_DAILY_CAP, heliusSpentToday } from "./budget";
import { runAsJob } from "./spend";
import { freezeCohort, loadCohortFile, loadCohortIntoDb, cohortMints, takeSnapshot } from "./study";
import { loadReport, scanToken } from "./scan";
import { ownerBalance } from "./solana";
import { precomputeDeep } from "./deep";
import { backfillEvidence, baselineReport, retraceVersionErrors, collectH2, collectOutcomes, collectP48, collectUpstream, HORIZONS, pinBaseline, refreshStudyCaches } from "./analysis";
import { unpaintedHorizons } from "./reportCheck";
import { STUDY_DRY_RUN } from "./dryRun";

// The Helius key is shared with other production bots: background work stops for the day once the
// estimated spend reaches this cap (on-demand scans from users are not affected).

// Background jobs, run inside the web process (one Railway service + one volume):
//  - freeze: once, when FREEZE_COHORT=1 and no cohort exists yet;
//  - daily snapshot of every cohort/control token (market numbers + top 40 holders);
//  - baseline entity scan of every token that has no report yet;
//  - daily on-chain balances of the members of every multi-wallet entity (for H2).
// Each step is idempotent and keyed by UTC day, so a restart simply resumes.

let running = false;
const TICK_MS = 10 * 60_000;
const BASELINE_BUDGET_MS = 9 * 60_000;

export function startJobs() {
  // Dress rehearsal (Addendum 11-dic (b) §A.3/A.6): the study jobs stay off (no CoinGecko, no RPC); only the
  // study-cache refresh and the /report watchdog run, as in the production tick, so a horizon that comes due
  // can be watched being painted without a restart. Never in production (STUDY_DRY_RUN is refused there).
  if (STUDY_DRY_RUN && process.env.RUN_JOBS !== "1") {
    const g = globalThis as unknown as { __hxDryTick?: boolean };
    if (g.__hxDryTick) return;
    g.__hxDryTick = true;
    const every = Number(process.env.HX_REFRESH_MS || 60_000);
    log(`dry run: study jobs off; cache refresh + /report check every ${every} ms`);
    setInterval(() => { void refreshStudyCaches(log).catch((e) => log(`refresh failed: ${(e as Error).message}`)).then(() => checkReportPaints()); }, every);
    return;
  }
  // The study jobs run only where RUN_JOBS=1 (production). A local clone serves on-demand scans only, so a
  // reviewer's key is never spent on the 280-token study.
  if (process.env.RUN_JOBS !== "1" || process.env.DISABLE_JOBS === "1") return;
  const g = globalThis as unknown as { __hxJobs?: boolean };
  if (g.__hxJobs) return;
  g.__hxJobs = true;
  // Warm the /report caches right after boot so no visitor waits for the study computation.
  setTimeout(() => { void refreshStudyCaches(log).catch((e) => log(`study warm-up failed: ${(e as Error).message}`)); }, 3_000);
  setTimeout(tick, 15_000);
  setInterval(tick, TICK_MS);
}

function log(s: string) {
  console.log(`[jobs] ${new Date().toISOString()} ${s}`);
}

export async function tick() {
  if (running) return;
  running = true;
  // Every RPC call made inside the tick is counted as spent by the jobs (11-dic (e) §6).
  try {
    await runAsJob(tickBody);
  } finally {
    running = false;
  }
}

async function tickBody() {
  try {
    if (!loadCohortFile()) {
      if (process.env.FREEZE_COHORT === "1") {
        await runJob("freeze", "all", () => freezeCohort(log).then((f) => `${f.cohort.length} + ${f.control.length}`));
      }
      return;
    }
    loadCohortIntoDb();
    const mints = cohortMints();
    await runJob("snapshot", utcDay(), async () => {
      let n = 0;
      for (const m of mints) {
        await takeSnapshot(m.mint);
        n++;
      }
      return `${n} tokens`;
    });
    // Raw evidence for baselines scanned before reports stored it (cache only, no API calls).
    const bf = backfillEvidence();
    if (bf) log(`evidence backfilled for ${bf} reports`);
    await retraceVersionErrors(log, () => canSpend("background"));
    // Study outcomes (idempotent per token and horizon; nothing happens before a horizon is due).
    await collectOutcomes(log);
    await collectP48();
    await collectH2(log);
    // Baseline scans, with a time budget per tick so the daily jobs above are never starved.
    const tickStart = Date.now();
    for (const m of mints) {
      if (pinBaseline(m.mint)) continue;
      if (Date.now() - tickStart > BASELINE_BUDGET_MS) break;
      if (!canSpend("background")) {
        log(`baseline scans paused: ~${heliusSpentToday()} Helius credits today (background stops at ${backgroundLimit()} of cap ${HELIUS_DAILY_CAP})`);
        break;
      }
      try {
        await scanToken(m.mint, () => {}, { maxHolders: 40 });
        pinBaseline(m.mint);
        log(`baseline scan ${m.mint} ok`);
      } catch (e) {
        log(`baseline scan ${m.mint} failed: ${(e as Error).message.slice(0, 120)}`);
      }
    }
    const nb = await entityBalances(mints.map((m) => m.mint));
    if (!nb.startsWith("0 ")) log(`entity balances: ${nb}`);
    // Audit data for token families (PREREG change 7-dic): the first funder one hop above each root.
    await collectUpstream(mints.map((m) => m.mint), log, () => canSpend("background"), tickStart + BASELINE_BUDGET_MS + 4 * 60_000);
    // Deep X-ray precompute (v1.1 synthetic bases), one token per tick, never in the daily study window
    // (10:53-12:53 UTC) and only under the daily RPC cap.
    const mins = new Date().getUTCHours() * 60 + new Date().getUTCMinutes();
    if (mins < 10 * 60 + 53 || mins > 12 * 60 + 53) {
      const { classifyExits } = await import("./exits");
      const { deepTargets } = await import("./deep");
      const first = deepTargets(100);
      await classifyExits([...first, ...mints.map((m) => m.mint).filter((m) => !first.includes(m))], log, Date.now() + 4 * 60_000);
    }
    await refreshStudyCaches(log);
    await checkReportPaints();
    if (mins < 10 * 60 + 53 || mins > 12 * 60 + 53) await precomputeDeep(() => canSpend("background"), log);
  } catch (e) {
    log(`tick error: ${(e as Error).message}`);
  }
}

/**
 * Watchdog (Addendum 11-dic §0): once a horizon is more than 30 minutes past due (T0 + h days + 1 h), /report must
 * paint it. Fetches the page from this same process, as a visitor would, and logs an error line if it does not.
 */
async function checkReportPaints(): Promise<void> {
  const file = loadCohortFile();
  if (!file) return;
  const t0 = Date.parse(file.t0);
  const overdue = HORIZONS.filter((h) => Date.now() > t0 + h * 86400_000 + 3600_000 + 30 * 60_000);
  if (!overdue.length) return;
  try {
    const res = await fetch(`http://127.0.0.1:${process.env.PORT || 3000}/report`, { signal: AbortSignal.timeout(60_000) });
    const problems = res.ok ? unpaintedHorizons(await res.text(), [...overdue]) : [`/report HTTP ${res.status}`];
    if (problems.length) console.error(`[jobs] ${new Date().toISOString()} ERROR /report does not paint overdue horizons: ${problems.join("; ")}`);
  } catch (e) {
    console.error(`[jobs] ${new Date().toISOString()} ERROR /report check failed: ${(e as Error).message}`);
  }
}

async function runJob(job: string, day: string, fn: () => Promise<string>) {
  const d = getDb();
  const row = d.prepare("SELECT status FROM job_runs WHERE job = ? AND day = ?").get(job, day) as { status: string } | undefined;
  if (row?.status === "done") return;
  d.prepare("INSERT INTO job_runs (job, day, started_at, status) VALUES (?, ?, ?, 'running') ON CONFLICT(job, day) DO UPDATE SET started_at = excluded.started_at, status = 'running'").run(job, day, Date.now());
  try {
    const detail = await fn();
    d.prepare("UPDATE job_runs SET status = 'done', finished_at = ?, detail = ? WHERE job = ? AND day = ?").run(Date.now(), detail, job, day);
    log(`${job} ${day} done: ${detail}`);
  } catch (e) {
    d.prepare("UPDATE job_runs SET status = 'failed', finished_at = ?, detail = ? WHERE job = ? AND day = ?").run(Date.now(), (e as Error).message.slice(0, 300), job, day);
    log(`${job} ${day} failed: ${(e as Error).message}`);
  }
}

/** On-chain balance of every member of a multi-wallet entity in the baseline report (max 100/token). */
async function entityBalances(mints: string[]): Promise<string> {
  const { evaluate } = await import("./scan");
  const d = getDb();
  let tokens = 0;
  // After the final (7-day) outcome (11-dic (e) §4): synthetic holder bases (v1 or v1.2) and home-page tokens only,
  // under the jobs' lower ceiling. Before it, nothing changes.
  const final = finalOutcomeAt() !== null;
  if (final) {
    const { homeMints, trackedAfterFinal } = await import("./tracked");
    const keep = trackedAfterFinal();
    // Home-page tokens first: if the ceiling cuts the read short, the tokens on the page are the ones kept fresh.
    const home = new Set(homeMints());
    mints = mints.filter((m) => keep.has(m)).sort((a, b) => Number(home.has(b)) - Number(home.has(a)));
  }
  for (const mint of mints) {
    if (final && !canSpend("background")) {
      log(`entity balances paused: ~${heliusSpentToday()} Helius credits today (jobs stop at ${backgroundLimit()})`);
      break;
    }
    const r = baselineReport(mint);
    if (!r) continue;
    const ev = evaluate(r, { highConfidenceOnly: false, includeNonPersons: false });
    const members = ev.entities.flatMap((e) => e.members).slice(0, 100);
    if (!members.length) continue;
    const done = d.prepare("SELECT 1 FROM snapshots WHERE mint = ? AND day = ?").get(`${mint}:entities`, utcDay());
    if (done) continue; // idempotent per token and day: a restart resumes where it stopped
    const balances: Record<string, number | null> = {};
    for (const a of members) {
      try {
        balances[a] = await ownerBalance(a, mint);
      } catch {
        balances[a] = null;
      }
    }
    d.prepare("INSERT INTO snapshots (mint, day, taken_at, json) VALUES (?, ?, ?, ?) ON CONFLICT(mint, day) DO NOTHING").run(`${mint}:entities`, utcDay(), Date.now(), JSON.stringify({ balances, entities: ev.entities.map((e) => ({ id: e.id, members: e.members })) }));
    tokens++;
  }
  return `${tokens} tokens`;
}
