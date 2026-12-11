import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

// Addendum 11-dic (e) §3, §4 and §6, on the rehearsal clock (14-dic, the day the 7-day outcome comes due).
const T7 = Date.parse("2026-12-14T11:55:00Z");

async function fresh() {
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hx-final-"));
  process.env.HELIUS_DAILY_CREDIT_CAP = "12000";
  process.env.HELIUS_VISITOR_RESERVE = "6000";
  const g = globalThis as Record<string, unknown>;
  for (const k of ["__hxFinal", "__hxTracked", "__hxJobCtx"]) delete g[k];
  vi.resetModules();
  const db = await import("@/lib/db");
  const budget = await import("@/lib/budget");
  const spend = await import("@/lib/spend");
  const { HELIUS_CREDITS } = await import("@/lib/solana");
  return { db, budget, spend, W: HELIUS_CREDITS };
}
const spendCalls = (db: typeof import("@/lib/db"), endpoint: string, calls: number) =>
  db.getDb().prepare("INSERT INTO api_calls (provider, day, endpoint, calls) VALUES ('helius', ?, ?, ?) ON CONFLICT(provider, day, endpoint) DO UPDATE SET calls = calls + excluded.calls").run(db.utcDay(), endpoint, calls);

afterEach(() => vi.useRealTimers());

describe("after the final outcome", () => {
  it("the jobs' ceiling stays at cap - reserve until the 7-day outcome is stored, then drops to 1,500", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(T7);
    const { db, budget } = await fresh();
    // 3- and 5-day outcomes stored, 7-day not yet: nothing changes.
    db.getDb().prepare("INSERT INTO snapshots (mint, day, taken_at, json) VALUES ('A:outcome', 'h5', ?, '{}')").run(T7 - 2 * 86400_000);
    expect(budget.finalOutcomeAt()).toBeNull();
    expect(budget.backgroundLimit()).toBe(6_000);
    spendCalls(db, "getAccountInfo", 2_000);
    expect(budget.canSpend("background")).toBe(true);
    // The 7-day outcome enters; within a minute the rule reads it.
    db.getDb().prepare("INSERT INTO snapshots (mint, day, taken_at, json) VALUES ('A:outcome', 'h7', ?, '{}')").run(T7 + 60_000);
    vi.setSystemTime(T7 + 2 * 60_000);
    expect(budget.finalOutcomeAt()).toBe(T7 + 60_000);
    expect(budget.backgroundLimit()).toBe(1_500);
    expect(budget.canSpend("background")).toBe(false);
    expect(budget.canSpend("visitor")).toBe(true);
  });

  it("an outcome of another horizon or a daily snapshot named h7 elsewhere does not trigger it", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(T7);
    const { db, budget } = await fresh();
    db.getDb().prepare("INSERT INTO snapshots (mint, day, taken_at, json) VALUES ('A:entities', 'h7', ?, '{}')").run(T7);
    expect(budget.finalOutcomeAt()).toBeNull();
  });
});

describe("Deep X-ray on request", () => {
  it("runs only if 3,000 credits stay for scans after it", async () => {
    const { db, budget } = await fresh();
    expect(budget.deepAffordable()).toBe(true);
    spendCalls(db, "getAccountInfo", 6_000); // 6,000 left: 3,000 after a Deep X-ray
    expect(budget.deepAffordable()).toBe(true);
    spendCalls(db, "getAccountInfo", 1);
    expect(budget.deepAffordable()).toBe(false);
    expect(budget.DEEP_PAUSED_TEXT).toBe("Deep X-ray is paused for today to keep scans available. It resets at 00:00 UTC.");
  });
});

describe("spend split and alerts", () => {
  it("counts jobs and visitors apart and logs once at 50 % and once at 90 %", async () => {
    const { db, spend, W } = await fresh();
    const lines: string[] = [];
    const log = (s: string) => lines.push(s);
    const call = (method: string, n: number, job: boolean) => {
      for (let i = 0; i < n; i++) {
        db.countCall("helius", method);
        const f = () => spend.recordSpend(W[method] ?? 1, W, log);
        if (job) void spend.runAsJob(async () => f());
        else f();
      }
    };
    spendCalls(db, "getBalance", 1_000); // before the split was tracked
    call("getTransactionsForAddress", 400, true); // 4,000 credits by the jobs
    expect(lines).toHaveLength(0);
    call("getAsset", 150, false); // 1,500 by visitors: total 6,500 > 50 %
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/passed 50% .* 6,000 of 12,000 credits \(jobs 4,000, visitors 1,000, before the split was tracked 1,000\)/);
    call("getAsset", 50, false);
    expect(lines).toHaveLength(1); // once a day
    call("getTransactionsForAddress", 400, true); // 4,000 more by the jobs: 11,000 in all, past 90 % at 10,800
    expect(lines).toHaveLength(2);
    expect(lines[1]).toMatch(/passed 90% .* \(jobs 7,800, visitors 2,000, before the split was tracked 1,000\)/);
    expect(spend.spendSplit(W)).toEqual({ total: 11_000, jobs: 8_000, visitors: 2_000, untracked: 1_000 });
  });
});
