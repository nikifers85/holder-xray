import { describe, expect, it } from "vitest";
import { liveSpans, type LiveCand } from "@/lib/deep";

// Addendum 11-dic (c) §1.5: a Deep X-ray run today changes the "Still live" row from today on; the history
// ("Earlier in this row") never changes backwards.
const day = (d: string, h = 0) => Date.parse(`${d}T00:00:00Z`) + h * 3600_000;
const cand = (mint: string, finishedAt: number): LiveCand => ({ mint, symbol: mint.toUpperCase(), finishedAt, scannedAt: day("2026-12-07", 11), priceT0: 1, holdersT0: 2000, holdersOnChain: 2000 });
const liq: Record<string, Record<string, number>> = {
  a: { "2026-12-09": 300_000, "2026-12-10": 250_000, "2026-12-11": 200_000 },
  b: { "2026-12-09": 900_000, "2026-12-10": 800_000, "2026-12-11": 700_000 },
};
const snapOf = (mint: string, d: string) => (liq[mint]?.[d] ? { takenAt: day(d, 0.05), priceUsd: 1, fdvUsd: 1e6, liquidityUsd: liq[mint][d], volume24hUsd: 50_000 } : null);
const days = ["2026-12-09", "2026-12-10", "2026-12-11"];

describe("still-live history", () => {
  it("a Deep X-ray finished today counts from today only", () => {
    const before = liveSpans(days, [cand("a", day("2026-12-08", 15))], snapOf);
    expect(before.map((s) => [s.mint, s.from, s.to])).toEqual([["a", "2026-12-09", "2026-12-11"]]);
    // b has more liquidity every day, but its Deep X-ray finished on 11 Dec at 09:00
    const after = liveSpans(days, [cand("a", day("2026-12-08", 15)), cand("b", day("2026-12-11", 9))], snapOf);
    expect(after.map((s) => [s.mint, s.from, s.to])).toEqual([["a", "2026-12-09", "2026-12-10"], ["b", "2026-12-11", "2026-12-11"]]);
    // every day before today is exactly what it was
    const byDay = (sp: typeof before) => days.filter((d) => d < "2026-12-11").map((d) => sp.find((s) => s.from <= d && d <= s.to)?.mint ?? null);
    expect(byDay(after)).toEqual(byDay(before));
  });
  it("no token meets the rule: no spans", () => {
    expect(liveSpans(days, [cand("a", day("2026-12-12"))], snapOf)).toEqual([]);
  });
});
