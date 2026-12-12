import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

// Addendum 11-dic (e) §1: a value stored in SQLite is never served once a newer snapshot or outcome exists.

async function freshModules() {
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hx-stored-"));
  const g = globalThis as Record<string, unknown>;
  for (const k of ["__hxStudyCaches", "__hxStudyWarmed", "__hxDeep", "__hxListing"]) delete g[k];
  vi.resetModules();
  const db = await import("@/lib/db");
  const sc = await import("@/lib/storedCache");
  return { db, sc };
}
const put = (db: typeof import("@/lib/db"), mint: string, day: string, at: number) =>
  db.getDb().prepare("INSERT INTO snapshots (mint, day, taken_at, json) VALUES (?, ?, ?, '{}')").run(mint, day, at);

describe("stored caches", () => {
  it("a stored value is served only under the fingerprint it was computed from", async () => {
    const { db, sc } = await freshModules();
    put(db, "A", "2026-12-11", 1_000);
    const k0 = sc.snapshotFingerprint();
    sc.writeStored("x", k0, { v: 1 });
    expect(sc.readStored("x", sc.snapshotFingerprint())).toEqual({ v: 1 });
    // the 5-day outcome enters
    put(db, "A:outcome", "h5", 2_000);
    expect(sc.snapshotFingerprint()).not.toBe(k0);
    expect(sc.readStored("x", sc.snapshotFingerprint())).toBeNull();
  });

  it("a newer daily snapshot also invalidates it, even with an older taken_at", async () => {
    const { db, sc } = await freshModules();
    put(db, "A", "2026-12-11", 5_000);
    const k0 = sc.snapshotFingerprint();
    sc.writeStored("x", k0, 1);
    put(db, "B", "2026-12-12", 4_000);
    expect(sc.readStored("x", sc.snapshotFingerprint())).toBeNull();
  });

  it("the Still-live key moves with the daily snapshot and finished Deep X-rays, not with outcomes or time", async () => {
    const { db, sc } = await freshModules();
    put(db, "A", "2026-12-11", 1_000);
    const k0 = sc.dailyFingerprint();
    put(db, "A:outcome", "h5", 2_000);
    expect(sc.dailyFingerprint()).toBe(k0);
    put(db, "A", "2026-12-12", 3_000);
    const k1 = sc.dailyFingerprint();
    expect(k1).not.toBe(k0);
    db.cacheSet("deep:v1:A", { status: "done" }, 1_000);
    expect(sc.dailyFingerprint()).not.toBe(k1);
  });

  it("after a restart the study is recomputed, not read, when an outcome entered since it was stored", async () => {
    const { db, sc } = await freshModules();
    put(db, "A", "2026-12-11", 1_000);
    const an1 = await import("@/lib/analysis");
    await an1.refreshStudyCaches();
    const k0 = sc.snapshotFingerprint();
    expect(sc.readStored("study-v1", k0)).not.toBeNull();
    put(db, "A:outcome", "h5", 2_000);
    const k1 = sc.snapshotFingerprint();
    expect(sc.readStored("study-v1", k1)).toBeNull();
    // restart: empty memory, same database
    const g = globalThis as Record<string, unknown>;
    delete g.__hxStudyCaches;
    delete g.__hxStudyWarmed;
    vi.resetModules();
    const an2 = await import("@/lib/analysis");
    an2.cachedStudy("v1");
    const sc2 = await import("@/lib/storedCache");
    expect(sc2.readStored("study-v1", k1)).not.toBeNull(); // recomputed under the new fingerprint and stored again
  });
});

describe("study refresh without a timer (12-dic (b) §2)", () => {
  it("recomputes only when a stored row changes, including a row rewritten in place", async () => {
    const { db } = await freshModules();
    db.getDb().prepare("INSERT INTO snapshots (mint, day, taken_at, json) VALUES ('A', '2026-12-11', 1000, '{}')").run();
    const an = await import("@/lib/analysis");
    const lines: string[] = [];
    await an.refreshStudyCaches((s) => lines.push(s));
    expect(lines.filter((l) => l.includes("recomputed"))).toHaveLength(1);
    // Two hours later, no new data: nothing is recomputed.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 2 * 3600_000);
    await an.refreshStudyCaches((s) => lines.push(s));
    expect(lines.filter((l) => l.includes("recomputed"))).toHaveLength(1);
    // A study row rewritten in place (taken_at unchanged) still triggers a recompute.
    an.touchStudyData();
    await an.refreshStudyCaches((s) => lines.push(s));
    expect(lines.filter((l) => l.includes("recomputed"))).toHaveLength(2);
    vi.useRealTimers();
  }, 60_000);
});
