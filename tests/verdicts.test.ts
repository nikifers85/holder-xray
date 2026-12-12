import { describe, expect, it } from "vitest";
import { pIs, registeredResults, registeredSummary } from "@/lib/verdicts";
import { deepLine, deepRange } from "@/lib/deepLine";

// Minimal study shape: only the fields registeredResults() reads.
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
  } as unknown as Parameters<typeof registeredResults>[0];
}

describe("registered tests (no per-hypothesis verdict)", () => {
  const ready = (x: object) => ({ ...x, horizons: [{ h: 7, ready: true }] }) as unknown as Parameters<typeof registeredSummary>[0];
  it("reports each of the five tests on its own", () => {
    const r = registeredResults(study({ h1: 0.2, f: 0.01, h2: 0.04, h3f: 0.3, h3m: 0.049 }));
    expect(r.map((x) => x.id)).toEqual(["H1a", "H1b", "H2", "H3a", "H3b"]);
    expect(r.map((x) => x.significant)).toEqual([false, true, true, false, true]);
  });
  it("summary counts significant tests and names them", () => {
    const s = registeredSummary(ready(study({ h1: 0.2, f: 0.01, h2: 0.5, h3f: 0.3, h3m: 0.0004 })));
    expect(s).toBe("2 of 5 registered tests significant after Holm correction: H1b (Holm p = 0.010), H3b (Holm p < 0.001).");
  });
  it("missing p-values are 'not computable', never significant", () => {
    const r = registeredResults(study({}));
    expect(r.every((x) => x.significant === null)).toBe(true);
    expect(registeredSummary(ready(study({ h1: 0.5, f: 0.5, h3f: 0.5, h3m: 0.5 })))).toMatch(/0 of 5 .*\(1 not computable\)/);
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

describe("survival by launchpad (Addendum 12-dic §2)", () => {
  const row = (launchpad: string, d1: boolean | null, d3: boolean | null, group = "cohort") => ({ group, launchpad, dead: { d1, d3, d5: null, d7: null } });
  const rows = [
    ...Array.from({ length: 20 }, (_, i) => row("pump.fun", i < 5, i < 10)),
    ...Array.from({ length: 3 }, (_, i) => row("Bags", i < 1, i < 2)),
    row("control", true, true, "control"),
  ];
  it("counts deaths per horizon, flags small launchpads and leaves the control group out", async () => {
    const { survivalByLaunchpad, deadLine } = await import("@/lib/verdicts");
    const s = survivalByLaunchpad(rows);
    expect(s.pads.map((p) => [p.launchpad, p.n, p.enough])).toEqual([["pump.fun", 20, true], ["Bags", 3, false]]);
    expect(s.pads[0].byH[1]).toEqual({ deaths: 5, known: 20 });
    expect(s.pads[0].byH[5]).toBeNull();
    expect(s.all.byH[3]).toEqual({ deaths: 12, known: 23 });
    expect(deadLine(rows)).toEqual({ h: 3, deaths: 12, n: 23, pct: 52 });
  });
});
