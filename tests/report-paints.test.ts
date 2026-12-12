import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { unpaintedHorizons } from "@/lib/reportCheck";

// Regression for Addendum 11-dic §0: on 10-11 Dec the 3-day outcome was in /api/study/results (ready: true) but
// /report still said "Available after …", because each bundled copy of analysis.ts kept its own cache.

const exCell = (h: number, known: number) => `<td class="text-right" data-ex-h="${h}" data-known="${known}">x</td>`;
function html(painted: Record<number, boolean>) {
  const blocks = [1, 3, 5, 7].map((h) => `<div data-horizon="${h}" data-ready="${painted[h] ? "1" : "0"}" class="p-4">…</div>`).join("");
  const ex = ["E1", "E2", "E3", "E4"].map((id) => `<div data-ex="${id}"><table><tr>${[1, 3, 5, 7].map((h) => exCell(h, painted[h] ? 25 : 0)).join("")}</tr></table></div>`).join("");
  return `<main>${blocks}${ex}</main>`;
}

describe("/report paints every ready horizon", () => {
  it("passes when the group table and the E1–E4 columns are filled", () => {
    expect(unpaintedHorizons(html({ 1: true, 3: true }), [1, 3])).toEqual([]);
  });
  it("flags the 11 Dec failure: 3-day ready in the API, not painted", () => {
    const p = unpaintedHorizons(html({ 1: true, 3: false }), [1, 3]);
    expect(p).toContain('h3: group table shows "Available after"');
    expect(p).toContain("h3: E1 column empty");
    expect(p.some((x) => x.startsWith("h1"))).toBe(false);
  });
  it("flags a missing exploratory table", () => {
    expect(unpaintedHorizons(html({ 1: true }).replace('data-ex="E4"', 'data-x="E4"'), [1])).toContain("h1: E4 table missing");
  });
});

describe("study cache is shared by every bundled copy of analysis.ts", () => {
  it("a value refreshed by one copy (the jobs tick) is the one another copy (a page) serves", async () => {
    process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hx-cache-"));
    vi.resetModules();
    const jobsCopy = await import("@/lib/analysis");
    await jobsCopy.refreshStudyCaches();
    const fromJobs = jobsCopy.cachedStudy("v1");
    vi.resetModules();
    const pageCopy = await import("@/lib/analysis");
    expect(pageCopy).not.toBe(jobsCopy); // two module instances, as in the Next.js build
    expect(pageCopy.cachedStudy("v1")).toBe(fromJobs);
    expect(pageCopy.cachedExploratory()).toBe(jobsCopy.cachedExploratory());
  }, 120_000);
});
