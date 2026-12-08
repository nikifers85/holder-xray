import { describe, expect, it } from "vitest";
import { h2FlagFor } from "@/lib/analysis";

const E = [{ members: ["a", "b"] }, { members: ["c", "d"] }];

describe("H2 flag: unread balances are unknown, never 0", () => {
  it("flags an entity whose summed balance fell by >= 10 %", () => {
    expect(h2FlagFor(E, { a: 100, b: 100, c: 50, d: 50 }, { a: 0, b: 180, c: 50, d: 50 })).toBe(true);
  });
  it("a sale to zero (token accounts closed, read as 0) is a real drop", () => {
    expect(h2FlagFor(E, { a: 100, b: 100, c: 50, d: 50 }, { a: 0, b: 0, c: 50, d: 50 })).toBe(true);
  });
  it("is false only when every entity is fully known and none fell", () => {
    expect(h2FlagFor(E, { a: 100, b: 100, c: 50, d: 50 }, { a: 95, b: 100, c: 50, d: 60 })).toBe(false);
  });
  it("is unknown (null) when a balance could not be read and nothing known fell", () => {
    expect(h2FlagFor(E, { a: 100, b: 100, c: 50, d: 50 }, { a: null, b: 100, c: 50, d: 50 })).toBeNull();
    expect(h2FlagFor(E, { a: 100, b: 100, c: 50, d: 50 }, { b: 100, c: 50, d: 50 })).toBeNull();
  });
  it("an unknown T0 balance also makes that entity unknown", () => {
    expect(h2FlagFor(E, { a: null, b: 100, c: 50, d: 50 }, { a: 0, b: 0, c: 50, d: 50 })).toBeNull();
  });
  it("a known drop in one entity flags even if another entity is unknown", () => {
    expect(h2FlagFor(E, { a: 100, b: 100, c: 50, d: 50 }, { a: 0, b: 0, c: null, d: 50 })).toBe(true);
  });
});
