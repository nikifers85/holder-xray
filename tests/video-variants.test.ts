import { describe, expect, it } from "vitest";
// @ts-expect-error plain ES module of the video pipeline
import { h3BothText, h3DeathsText, h1Text, H1_KINDS, countText, retWords, retFigure, medianSentence } from "../scripts/video/script.mjs";
import measured from "../scripts/video/variant-durations.json";

// Addendum 13-dic §1.4: every combination of the final video's scene 5 verdicts, wording and length.
const FULL_MAX = 177, X_MAX = 132;
const sec = (t: string) => {
  const v = (measured.sentences as Record<string, number>)[t];
  if (v === undefined) throw new Error(`not measured (run node scripts/video/variants.mjs): ${t}`);
  return v;
};
const bools = [true, false];

describe("scene 5 verdict wording (13-dic §1)", () => {
  it("full video: both H3 tests after Holm", () => {
    expect(h3BothText(true, true)).toBe("Both are registered tests, and both hold.");
    expect(h3BothText(true, false)).toBe("Both are registered tests: the one on deaths holds, the one on returns does not.");
    expect(h3BothText(false, true)).toBe("Both are registered tests: the one on returns holds, the one on deaths does not.");
    expect(h3BothText(false, false)).toBe("Both are registered tests, and neither holds.");
  });
  it("cut for X: H3a alone", () => {
    expect(h3DeathsText(true)).toBe("That is a registered test, and it holds.");
    expect(h3DeathsText(false)).toBe("That is a registered test, and it does not hold.");
  });
  it("H1: held, failed with the contrary sign, failed with the expected sign, no sign", () => {
    expect(H1_KINDS.map(h1Text)).toEqual([
      "My first hypothesis held: tokens with more hidden concentration did worse.",
      "My first hypothesis failed: tokens with more hidden concentration did not die more. They died less.",
      "My first hypothesis failed: tokens with more hidden concentration died more, but the test does not hold.",
      "My first hypothesis was not confirmed.",
    ]);
  });
  it("closing count, singular and plural", () => {
    expect(countText(0, 5)).toBe("None of the five registered tests reached significance. Every result is on the site.");
    expect(countText(1, 5)).toBe("One of the five registered tests reached significance. Every result is on the site.");
    expect(countText(2, 5)).toBe("Two of the five registered tests reached significance. Every result is on the site.");
    expect(countText(5, 5)).toBe("All five registered tests reached significance. Every result is on the site.");
  });
  it("median sentence never says 100% (14-dic §1.2)", () => {
    expect(retWords(-0.9997)).toBe("more than 99.9%");
    expect(retFigure(-0.9997)).toBe("99.97%");
    expect(retWords(-0.996)).toBe("99.6%");
    expect(retWords(-0.513)).toBe("51%");
    expect(retWords(-1)).toBe("100%");
    expect(medianSentence({ syn: { ret: -0.9997 }, rest: { ret: -0.513 } })).toBe(
      "The median flagged token was down more than 99.9%; the median of the rest, 51%.");
    expect(measured.base.median).toBe(medianSentence({ syn: { ret: -0.9997 }, rest: { ret: -0.513 } }));
  });
  it(`every combination fits: full video <= ${FULL_MAX} s, cut for X <= ${X_MAX} s`, () => {
    const rows: string[] = [];
    let worstFull = 0, worstX = 0;
    for (const a of bools) for (const b of bools) for (const k of H1_KINDS) for (const K of [0, 1, 2, 3, 4, 5]) {
      const tail = sec(h1Text(k)) + sec(countText(K, 5));
      const full = measured.base.full + sec(measured.base.median) + sec(h3BothText(a, b)) + tail;
      const x = measured.base.x + sec(h3DeathsText(a)) + tail;
      worstFull = Math.max(worstFull, full); worstX = Math.max(worstX, x);
      if (full > FULL_MAX || x > X_MAX) rows.push(`H3a ${a} H3b ${b} H1 ${k} K ${K}: ${full.toFixed(1)} / ${x.toFixed(1)}`);
    }
    expect(rows).toEqual([]);
    expect(worstFull).toBeLessThanOrEqual(FULL_MAX);
    expect(worstX).toBeLessThanOrEqual(X_MAX);
  });
});
