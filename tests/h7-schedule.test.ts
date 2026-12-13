import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

// Addendum 13-dic §2.1: the 7-day outcome is collected by the jobs tick once T0 + 7 d + 1 h has passed
// (14 Dec 2026 11:53:55 UTC), once per token, and a restart before or after that time still collects it.
const T0 = "2026-12-07T10:53:55.000Z";
const t0 = Date.parse(T0), H = 3600_000, DUE7 = t0 + 7 * 24 * H + H;
const mints = ["MintA", "MintB", "MintC"];

async function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hx-h7-"));
  process.env.DATA_DIR = dir;
  const entry = (mint: string, group: string) => ({ mint, symbol: mint, name: mint, group, launchpad: "pump.fun", pool: null, dex: null, poolCreatedAt: null, t0: { priceUsd: 1, fdvUsd: 1, liquidityUsd: 1e5, volume24hUsd: 1e5 } });
  fs.writeFileSync(path.join(dir, "cohort.json"), JSON.stringify({ t0: T0, rules: "x", universe: { pools: 0, plausibleMints: 0, afterPoolAge: 0 }, cohort: mints.slice(0, 2).map((m) => entry(m, "cohort")), control: [entry(mints[2], "control")] }));
  for (const k of Object.keys(globalThis)) if (k.startsWith("__hx")) delete (globalThis as Record<string, unknown>)[k];
  vi.resetModules();
  // Hourly candles from T0 to 14 Dec 13:00 (price 0.5 everywhere): no network.
  const candles: [number, number, number, number, number, number][] = [];
  for (let t = t0 - 2 * H; t <= DUE7 + 2 * H; t += H) candles.push([Math.floor(t / 1000), 0.5, 0.5, 0.5, 0.5, 1]);
  const calls: string[] = [];
  vi.doMock("@/lib/coingecko", async (orig) => {
    const real = (await orig()) as { cg: Record<string, unknown> };
    return { ...real, cg: { ...real.cg, ohlcv: async (mint: string) => { calls.push(mint); return { data: { data: { attributes: { ohlcv_list: candles } } } }; } } };
  });
  const db = await import("@/lib/db");
  // the 14 Dec daily snapshot (00:05 UTC), the one the outcome's liquidity and volume come from
  for (const m of mints) db.getDb().prepare("INSERT INTO snapshots (mint, day, taken_at, json) VALUES (?, '2026-12-14', ?, ?)").run(m, Date.parse("2026-12-14T00:05:00Z"), JSON.stringify({ takenAt: Date.parse("2026-12-14T00:05:00Z"), priceUsd: 0.5, liquidityUsd: 1e5, volume24hUsd: 1e5 }));
  const h7 = () => (db.getDb().prepare("SELECT mint, json FROM snapshots WHERE day = 'h7' AND mint LIKE '%:outcome'").all() as { mint: string; json: string }[]);
  return { db, h7, calls };
}

afterEach(() => { vi.useRealTimers(); vi.doUnmock("@/lib/coingecko"); });

describe("7-day outcome on 14 Dec (13-dic §2.1)", () => {
  it("is not collected one second before T0 + 7 d + 1 h and is collected one second after, once", async () => {
    const { h7, calls } = await setup();
    vi.useFakeTimers({ toFake: ["Date"] });
    const { collectOutcomes } = await import("@/lib/analysis");
    vi.setSystemTime(DUE7 - 1000);
    await collectOutcomes(() => {});
    expect(h7()).toHaveLength(0);
    vi.setSystemTime(DUE7 + 1000);
    const lines: string[] = [];
    await collectOutcomes((s) => lines.push(s));
    expect(h7()).toHaveLength(3);
    expect(lines).toContain("outcomes h7: 3 rows");
    const row = JSON.parse(h7()[0].json);
    expect(row.price).toMatchObject({ source: "ohlcv", price: 0.5 });
    expect(Math.abs(row.price.at - (t0 + 7 * 24 * H))).toBeLessThanOrEqual(H); // the hourly close nearest the horizon
    expect(row.snap.takenAt).toBe(Date.parse("2026-12-14T00:05:00Z"));
    // a later tick changes nothing (rows are written once)
    const n = calls.length;
    vi.setSystemTime(DUE7 + 3 * H);
    await collectOutcomes(() => {});
    expect(h7().map((r) => r.json)).toEqual(h7().map((r) => r.json));
    expect(calls.length).toBe(n);
  });

  it("a restart halfway through collects only the missing tokens", async () => {
    const { db, h7 } = await setup();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(DUE7 + 60_000);
    // one row already written by the process that was restarted
    db.getDb().prepare("INSERT INTO snapshots (mint, day, taken_at, json) VALUES ('MintA:outcome', 'h7', ?, '{\"h\":7,\"keep\":true}')").run(DUE7 + 30_000);
    const { collectOutcomes } = await import("@/lib/analysis");
    const lines: string[] = [];
    await collectOutcomes((s) => lines.push(s));
    expect(h7()).toHaveLength(3);
    expect(JSON.parse(h7().find((r) => r.mint === "MintA:outcome")!.json).keep).toBe(true);
    expect(lines).toContain("outcomes h7: 2 rows");
  });

  it("the jobs run a tick 15 s after start and every 10 minutes (so a restart at any time is covered)", async () => {
    await setup();
    process.env.RUN_JOBS = "1";
    vi.useFakeTimers();
    const st = vi.spyOn(globalThis, "setTimeout"), si = vi.spyOn(globalThis, "setInterval");
    const jobs = await import("@/lib/jobs");
    jobs.startJobs();
    expect(st.mock.calls.map((c) => c[1])).toContain(15_000);
    expect(si.mock.calls.map((c) => c[1])).toContain(10 * 60_000);
    delete process.env.RUN_JOBS;
    st.mockRestore(); si.mockRestore();
  });
});
