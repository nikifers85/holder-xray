import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import type { Report } from "@/lib/scan";

// Addendum 12-dic §1.3 and §1.4 on the real POPCAT scan of 12 Dec 2026 (tests/fixtures). Holder #4 (4xLp…9Qdg) paid the
// first SOL of holder #1 (51yZ…QU5j); 4xLp is in data/services.json ("high-volume service (heuristic)"), so engine v1.2
// treats it as a service and the link is cut. The page draws it as a weak link with its evidence, without merging.
const fx = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "popcat-2026-12-12.json"), "utf8")) as { report: Report; served: { metrics: Record<string, unknown>; groupsUsed: unknown[]; entities: number } };
const A1 = "51yZyDSnec4xnUv7XLRVYcDyV4x3wUtzrDcRaYbmQU5j";
const A4 = "4xLpwxgYuPwPvtQjE94RLS4WZ4aD8NJYYKr2AJk99Qdg";

beforeAll(() => {
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hx-reglinks-"));
});

describe("registry funder drawn as a weak link (12-dic §1.4)", () => {
  it("the engine v1.2 output is unchanged: no entity, same metrics as served in production", async () => {
    const { evaluate } = await import("@/lib/scan");
    const ev = evaluate(fx.report, { highConfidenceOnly: false, includeNonPersons: false, engine: "v1.2" });
    expect(ev.entities.filter((e) => e.members.length >= 2)).toHaveLength(0);
    expect(ev.groupsUsed).toEqual(fx.served.groupsUsed);
    expect(ev.metrics).toEqual(fx.served.metrics);
  });
  it("the payload adds one weak S1 link #4 -> #1 with its transaction, outside entities, metrics and the study", async () => {
    const { reportPayload } = await import("@/lib/payload");
    const { walletCoverage } = await import("@/lib/analysis");
    const before = JSON.stringify(walletCoverage(fx.report));
    const p = reportPayload(fx.report, { highConfidenceOnly: false, includeNonPersons: false });
    expect(p.registryLinks).toHaveLength(1);
    const g = p.registryLinks[0];
    expect(g.confidence).toBe("weak");
    expect(g.members).toEqual([A4, A1]);
    expect(g.evidence.text).toMatch(/Holder #4 4xLp…9Qdg paid the first SOL of #1 51yZ…QU5j on 2026-02-04/);
    expect(g.evidence.text).toMatch(/drawn but not merged/);
    expect(g.evidence.txs).toEqual([fx.report.holders.find((h) => h.address === A1)!.funding!.signature]);
    expect(p.entities.filter((e) => e.members.length >= 2)).toHaveLength(0);
    expect(p.groupsUsed.some((x) => x.members.includes(A4))).toBe(false);
    expect(p.axis.linkedWallets).toBe(0);
    expect(JSON.stringify(walletCoverage(fx.report))).toBe(before);
  });
  it("registered engine v1 view shows no registry link (v1 has no registry)", async () => {
    const { reportPayload } = await import("@/lib/payload");
    expect(reportPayload(fx.report, { highConfidenceOnly: false, includeNonPersons: false, engine: "v1" }).registryLinks).toHaveLength(0);
  });
});

describe("one coverage definition on the token page (12-dic §1.3)", () => {
  it("line, card, split and summary sentence give the same 32 of 36", async () => {
    const { reportPayload } = await import("@/lib/payload");
    const p = reportPayload(fx.report, { highConfidenceOnly: false, includeNonPersons: false });
    const c = p.coverageEngine;
    expect([c.found, c.total]).toEqual([32, 36]);
    expect([p.axis.coverage.traced + p.axis.coverage.fundedByService, p.axis.coverage.persons]).toEqual([32, 36]);
    expect(c.traced + c.service + c.nonPerson).toBe(c.found);
    expect(c.found + c.unknown).toBe(c.total);
    expect(p.axis.personWallets).toBe(36);
    expect(p.summary.sentences.at(-1)).toBe("Coverage: first funder found for 32 of 36 person wallets (89%), covering 67.0% of the supply.");
    // Engine metrics are not changed, only no longer shown as a second coverage.
    expect([p.metrics.traced, p.metrics.personsAnalyzed]).toEqual([28, 32]);
  });
});
