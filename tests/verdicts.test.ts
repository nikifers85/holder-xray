import { describe, expect, it } from "vitest";
import { pIs, verdicts } from "@/lib/verdicts";
import { deepLine, deepRange } from "@/lib/deepLine";

// Minimal study shape: only the fields verdicts() reads.
function study(p: { h1?: number; f?: number; h2?: number; h3f?: number; h3m?: number }) {
  return {
    tests: {
      h1Spearman: { rho: -0.3, p: 0, n: 250, pHolm: p.h1 ?? NaN },
      h1Fisher: { p: 0, pHolm: p.f ?? NaN, q5: { deaths: 30, n: 50 }, q1: { deaths: 10, n: 50 } },
      h2MannWhitney: { u: 1, p: 0, nA: 80, nB: 170, pHolm: p.h2 ?? NaN, medianFlagged: -0.5, medianNotFlagged: -0.1 },
    },
    h3: {
      fisher: { p: 0, pHolm: p.h3f ?? NaN, flagged: { deaths: 20, n: 42 }, notFlagged: { deaths: 60, n: 208 } },
      mannWhitney: { u: 1, p: 0, nA: 42, nB: 208, pHolm: p.h3m ?? NaN, medianFlagged: -0.6, medianNotFlagged: -0.2 },
    },
  } as unknown as Parameters<typeof verdicts>[0];
}

describe("verdicts", () => {
  it("H1 follows the primary Spearman test only; H3 either of its two tests", () => {
    const [h1, h2, h3] = verdicts(study({ h1: 0.2, f: 0.01, h2: 0.04, h3f: 0.3, h3m: 0.049 }));
    expect(h1.supported).toBe(false);
    expect(h2.supported).toBe(true);
    expect(h3.supported).toBe(true);
    expect(h3.pHolm).toBe(0.049);
  });
  it("missing p-values are 'not computable', never a verdict", () => {
    const [h1, h2] = verdicts(study({}));
    expect(h1.supported).toBeNull();
    expect(h2.supported).toBeNull();
    expect(h2.sentence).toMatch(/not computable/);
  });
  it("formats small p-values without '= <'", () => {
    expect(pIs(0.0004)).toBe(" < 0.001");
    expect(pIs(0.0123)).toBe(" = 0.012");
    expect(pIs(NaN)).toBe(" = n/a");
  });
});

describe("deepLine", () => {
  const res = { status: "done", tailHolders: 2729, traced: 59, estimate: { share: 1, lo: 0.9389, hi: 1 } };
  it("states the interval and the tail size", () => {
    expect(deepLine(res)).toBe("Beyond the top 40: an estimated 94–100% of 2,729 smaller holders share a first funder");
  });
  it("stays silent for collapsed tokens and thin samples", () => {
    expect(deepRange(res, true)).toBeNull();
    expect(deepRange({ ...res, traced: 3 })).toBeNull();
    expect(deepRange({ ...res, estimate: null })).toBeNull();
  });
});
