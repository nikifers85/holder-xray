import { describe, expect, it } from "vitest";
import { placeLabels } from "@/components/DeathCurveChart";
import type { DeathCurve } from "@/lib/verdicts";

// Addendum 12-dic (c) §1.1: every point label touches no line, no point and no other label (phone and desktop widths),
// with the production figures of 12 Dec and with a made-up 7-day point.
const pt = (h: number, deaths: number, n: number) => ({ h, deaths, n, pct: (100 * deaths) / n });
const curve = (extra: boolean): DeathCurve => ({
  horizons: [1, 3, 5, 7],
  due: extra ? [] : [{ h: 7, at: "2026-12-14T11:53:55.000Z" }],
  preliminary: !extra,
  atT0: null,
  drop: null,
  series: [
    { key: "synthetic", label: "s", n: 42, points: [pt(1, 17, 42), pt(3, 33, 42), pt(5, 34, 42), ...(extra ? [pt(7, 35, 42)] : [])] },
    { key: "rest", label: "r", n: 208, points: [pt(1, 68, 208), pt(3, 97, 208), pt(5, 115, 208), ...(extra ? [pt(7, 120, 208)] : [])] },
    { key: "control", label: "c", n: 30, points: [pt(1, 4, 30), pt(3, 4, 30), pt(5, 2, 30), ...(extra ? [pt(7, 3, 30)] : [])] },
  ],
});

describe("death chart labels", () => {
  for (const extra of [false, true]) {
    it(`are clear of lines, points and each other (${extra ? "with" : "without"} 7 days)`, () => {
      const placed = placeLabels(curve(extra));
      expect(placed).toHaveLength(extra ? 12 : 9);
      expect(placed.filter((p) => !p.clear)).toEqual([]);
      // the top series at day 1 sits above its point, the bottom one below
      expect(placed.find((p) => p.key === "synthetic" && p.h === 1)!.dy).toBeLessThan(0);
      expect(placed.find((p) => p.key === "control" && p.h === 1)!.dy).toBeGreaterThan(0);
    });
  }
});
