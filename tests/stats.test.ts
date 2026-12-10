import { describe, expect, it } from "vitest";
import { tCdf, bootstrapMedian, fisherGreater, holm, mannWhitneyLess, median, normCdf, ranks, spearmanNegative } from "@/lib/stats";

describe("stats", () => {
  it("median and ranks with ties", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    expect(median([])).toBeNull();
    expect(ranks([10, 20, 20, 30])).toEqual([1, 2.5, 2.5, 4]);
  });

  it("normal CDF", () => {
    expect(normCdf(0)).toBeCloseTo(0.5, 6);
    expect(normCdf(1.959964)).toBeCloseTo(0.975, 4);
    expect(normCdf(-1.644854)).toBeCloseTo(0.05, 4);
  });

  it("Spearman: perfect negative and no relation", () => {
    const x = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const neg = spearmanNegative(x, x.map((v) => -v * 2));
    expect(neg.rho).toBeCloseTo(-1, 6);
    expect(neg.p).toBeLessThan(0.001);
    const pos = spearmanNegative(x, x);
    expect(pos.p).toBeGreaterThan(0.99);
  });

  it("Student t CDF matches reference values", () => {
    expect(tCdf(-3.055, 28)).toBeCloseTo(0.00244, 4);
    expect(tCdf(2.048, 28)).toBeCloseTo(0.975, 3);
    expect(tCdf(0, 10)).toBeCloseTo(0.5, 8);
  });

  it("Fisher one-sided matches a textbook value", () => {
    // Lady tasting tea: 3/4 vs 1/4 → one-sided p = 17/70 ≈ 0.2429
    expect(fisherGreater(3, 4, 1, 4)).toBeCloseTo(17 / 70, 6);
    expect(fisherGreater(4, 4, 0, 4)).toBeCloseTo(1 / 70, 6);
    expect(fisherGreater(0, 4, 4, 4)).toBeCloseTo(1, 6);
  });

  it("Mann–Whitney: clearly smaller group gives a small p", () => {
    const A = [1, 2, 3, 4, 5, 6, 7, 8];
    const B = [11, 12, 13, 14, 15, 16, 17, 18];
    expect(mannWhitneyLess(A, B).u).toBe(0);
    expect(mannWhitneyLess(A, B).p).toBeLessThan(0.001);
    expect(mannWhitneyLess(B, A).p).toBeGreaterThan(0.99);
  });

  it("Holm adjustment", () => {
    const adj = holm([0.01, 0.04, 0.03]);
    expect(adj[0]).toBeCloseTo(0.03, 10);
    expect(adj[2]).toBeCloseTo(0.06, 10);
    expect(adj[1]).toBeCloseTo(0.06, 10); // monotone: max(0.06, 0.04)
  });

  it("bootstrap median is reproducible and brackets the median", () => {
    const xs = Array.from({ length: 101 }, (_, i) => i);
    const a = bootstrapMedian(xs, 2000);
    const b = bootstrapMedian(xs, 2000);
    expect(a).toEqual(b);
    expect(a.median).toBe(50);
    expect(a.lo!).toBeLessThan(50);
    expect(a.hi!).toBeGreaterThan(50);
  });
});

describe("ties (Addendum 10-dic)", () => {
  it("never splits a tie across groups", async () => {
    const { tieSafeGroups } = await import("@/lib/stats");
    // 46% zeros, like hidden concentration at T0: all zeros must land in one group.
    const v = [...Array(46).fill(0), ...Array.from({ length: 54 }, (_, i) => i + 1)];
    const g = tieSafeGroups(v, 5);
    expect(new Set(g.slice(0, 46)).size).toBe(1);
    expect(g[0]).toBe(0);
    // Top group = values above the 80th percentile only.
    const top = v.filter((_, i) => g[i] === 4);
    expect(Math.min(...top)).toBeGreaterThan(80 - 46);
    // Equal values elsewhere also share a group.
    const w = [1, 2, 2, 2, 2, 2, 3, 4, 5, 6];
    const gw = tieSafeGroups(w, 5);
    expect(new Set(gw.slice(1, 6)).size).toBe(1);
  });
  it("Spearman uses average ranks for ties", async () => {
    const { ranks } = await import("@/lib/stats");
    expect(ranks([0, 0, 0, 5, 7])).toEqual([2, 2, 2, 4, 5]);
  });
});

