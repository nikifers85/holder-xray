import { describe, expect, it } from "vitest";
// @ts-expect-error plain ESM script without types
import { fixPronunciations } from "../scripts/video/speak.mjs";

// Addendum 11-dic (c) §1.1: no homograph reaches the TTS without a fixed pronunciation.
describe("homographs", () => {
  it("marks a homograph with its fixed IPA", () => {
    expect(fixPronunciations("a token as still live, at", { live: "lˈaɪv" })).toBe("a token as still [live](/lˈaɪv/), at");
  });
  it.each(["live", "estimates", "read", "lead", "close", "record", "present", "separate", "use"])("fails on %s without a pronunciation", (w) => {
    expect(() => fixPronunciations(`we ${w} it`, {}, "sX")).toThrow(/homograph/);
  });
  it("leaves other words alone", () => {
    expect(fixPronunciations("estimated, delivered, closed", {})).toBe("estimated, delivered, closed");
  });
});
