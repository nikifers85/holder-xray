import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { dryRunDecision, isProductionEnv } from "@/lib/dryRun";

// Addendum 11-dic (b) §A.2: the dress-rehearsal switches never work in production.
describe("dress-rehearsal switches", () => {
  it("work on a local copy", () => {
    expect(dryRunDecision({ STUDY_DRY_RUN: "1" })).toEqual({ on: true, error: null });
    expect(dryRunDecision({})).toEqual({ on: false, error: null });
  });
  it.each([
    [{ RAILWAY_PROJECT_ID: "e8bc90f4" }],
    [{ RAILWAY_ENVIRONMENT_ID: "dd82b264" }],
    [{ RAILWAY_SERVICE_ID: "f1fff367" }],
    [{ RUN_JOBS: "1" }],
  ])("are refused with an error line in production (%o)", (prod) => {
    expect(isProductionEnv(prod)).toBe(true);
    const d = dryRunDecision({ ...prod, STUDY_DRY_RUN: "1", HX_FAKE_NOW: "2026-12-14T12:30:00Z" });
    expect(d.on).toBe(false);
    expect(d.error).toMatch(/refused in production/);
  });
  it("the fake clock preload does nothing in a Railway container and logs an error", () => {
    const r = spawnSync(process.execPath, ["--require", path.resolve("scripts/dryrun-clock.cjs"), "-e", "console.log(new Date().getUTCFullYear() === new Date(Date.now()).getUTCFullYear() && Math.abs(Date.now() - Number(process.argv[1])) < 60000)", String(Date.now())], {
      env: { ...process.env, RAILWAY_PROJECT_ID: "x", STUDY_DRY_RUN: "1", HX_FAKE_NOW: "2030-01-01T00:00:00Z" },
      encoding: "utf8",
    });
    expect(r.stderr).toMatch(/ERROR dryrun-clock ignored/);
    expect(r.stdout.trim()).toBe("true"); // clock untouched
  });
  it("the fake clock preload moves the clock locally", () => {
    const r = spawnSync(process.execPath, ["--require", path.resolve("scripts/dryrun-clock.cjs"), "-e", "console.log(new Date().toISOString().slice(0, 10))"], {
      env: { ...process.env, RAILWAY_PROJECT_ID: "", RAILWAY_ENVIRONMENT_ID: "", RAILWAY_SERVICE_ID: "", RAILWAY_ENVIRONMENT: "", RUN_JOBS: "", STUDY_DRY_RUN: "1", HX_FAKE_NOW: "2030-01-01T00:00:00Z" },
      encoding: "utf8",
    });
    expect(r.stdout).toMatch(/2030-01-01/);
  });
});
