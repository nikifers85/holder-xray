import { describe, expect, it, beforeEach } from "vitest";
import { buildEntities } from "@/lib/engine/entities";
import { annotationOf, factsV11, groupsV11, isService, registry, setFirstActivityForTests } from "@/lib/engine/v11";
import { buildLinkGroups } from "@/lib/engine/links";
import type { FundingFact, Holder, ScanFacts } from "@/lib/engine/types";

// Engine v1.1 rules (docs/AUDIT-v1.1.md §2). Holder addresses are placeholders; the Kraken hot wallet is
// the real registry entry that motivated v1.1.
const KRAKEN = "6LY1JzAFVZsP2a2xKrtU6znQMQ5h4i7tocWdgrkZzkzF";
const T = Date.UTC(2026, 10, 9, 18, 0) / 1000;

function holder(i: number, f: Partial<FundingFact> | null): Holder {
  const funding: FundingFact | null = f ? { funder: "F", root: "F", hops: ["F"], rootKind: "wallet", rootNote: "", lamports: 1e8, ts: T, signature: `s${i}`, ...f } : null;
  return { address: `W${i}`, rank: i + 1, amount: 1000, pct: 1, valueUsd: null, source: "coingecko", label: null, kind: "person", kindReason: "", pnl: null, funding, fundingStatus: funding ? "found" : "unknown" } as Holder;
}
function facts(h: Holder[]): ScanFacts {
  return { mint: "M", symbol: "X", name: "X", priceUsd: 1, liquidityUsd: 1e5, totalSupply: 1e9, holderCount: 100, cgTop10Pct: 10, holders: h, transfers: [], launchTrades: [], launchTs: null, walletTrades: [], counterpartyKinds: {}, previous: null, now: Date.now() };
}
const run = (f: ScanFacts) => buildEntities(factsV11(f), groupsV11(f, buildLinkGroups(f)));

describe("engine v1.1", () => {
  beforeEach(() => setFirstActivityForTests({ W0: true, W1: true, W2: true, W3: false }));

  it("a registry service never links, even when reached through relays (v1 linked them)", () => {
    const h = [0, 1, 2].map((i) => holder(i, { funder: `R${i}`, root: KRAKEN, hops: [`R${i}`, KRAKEN] }));
    const f = facts(h);
    expect(buildEntities(f, buildLinkGroups(f)).entities).toHaveLength(1); // v1
    expect(run(f).entities).toHaveLength(0); // v1.1
  });

  it("relayed S1 through an ordinary wallet is unchanged", () => {
    const h = [0, 1, 2].map((i) => holder(i, { funder: `R${i}`, root: "Dist", hops: [`R${i}`, "Dist"] }));
    expect(run(facts(h)).entities[0].members).toHaveLength(3);
  });

  it("direct funding of new wallets within 24 h merges", () => {
    const h = [0, 1, 2].map((i) => holder(i, { ts: T + i * 600 }));
    const e = run(facts(h)).entities;
    expect(e).toHaveLength(1);
    expect(e[0].members.sort()).toEqual(["W0", "W1", "W2"]);
  });

  it("a wallet that was not new gets a weak link only", () => {
    const h = [0, 1, 3].map((i) => holder(i, { ts: T + i * 600 }));
    const r = run(facts(h));
    expect(r.entities[0].members.sort()).toEqual(["W0", "W1"]);
    expect(r.groupsUsed.some((g) => g.confidence === "weak" && g.members.includes("W3"))).toBe(true);
  });

  it("fundings more than 24 h apart do not merge", () => {
    const h = [holder(0, { ts: T }), holder(1, { ts: T + 2 * 86400 })];
    expect(run(facts(h)).entities).toHaveLength(0);
  });

  it("a wallet with no stored first-activity flag is not assumed new", () => {
    setFirstActivityForTests({});
    const h = [0, 1].map((i) => holder(i, { ts: T }));
    expect(run(facts(h)).entities).toHaveLength(0);
  });

  it("a top-40 wallet in the registry is non-person", () => {
    const h = [holder(0, null), { ...holder(1, null), address: KRAKEN }];
    expect(factsV11(facts(h)).holders.find((x) => x.address === KRAKEN)!.kind).toBe("exchange");
  });
});

import { corroborateV12, groupsV12 } from "@/lib/engine/v11";
import type { LinkGroup } from "@/lib/engine/types";

describe("engine v1.2", () => {
  const g = (id: string, signal: LinkGroup["signal"], members: string[], confidence: LinkGroup["confidence"] = "medium"): LinkGroup =>
    ({ id, signal, members, via: null, confidence, evidence: { signal, text: "", txs: [], accounts: [] } });
  const run12 = (f: ScanFacts, stored: LinkGroup[]) => buildEntities(factsV11(f), groupsV12(f, stored), { highConfidenceOnly: false, includeNonPersons: false, corroborate: corroborateV12 });
  const f = () => facts([0, 1, 2].map((i) => holder(i, null)));

  it("S2 alone is weak and does not merge", () => {
    expect(run12(f(), [g("S2-1", "S2", ["W0", "W1"])]).entities).toHaveLength(0);
  });
  it("S3 alone does not merge", () => {
    expect(run12(f(), [g("S3-1", "S3", ["W0", "W1"])]).entities).toHaveLength(0);
  });
  it("S2 + S4 on the same wallets merge", () => {
    expect(run12(f(), [g("S2-1", "S2", ["W0", "W1"]), g("S4-1", "S4", ["W0", "W1"], "weak")]).entities).toHaveLength(1);
  });
  it("S3 + S4 never merge", () => {
    expect(run12(f(), [g("S3-1", "S3", ["W0", "W1"]), g("S4-1", "S4", ["W0", "W1"], "weak")]).entities).toHaveLength(0);
  });
  it("S3 never counts for a multi-token trader", () => {
    const mtt = "Fn9n3ftUzjhcmoLwXbTqJdATzamCp3xPEu4LmLSS8ELr";
    const out = groupsV12(f(), [g("S3-1", "S3", ["W0", mtt, "W1"])]);
    expect(out[0].members).toEqual(["W0", "W1"]);
  });
});

describe("inferred registry entries (Addendum 9-dic §1)", () => {
  it("an inferred annotation is visible but changes nothing in the engine", () => {
    const ISS = "Hq4Wa3Kzp1M43UqaADNJsP39dSGVPetJyqoENtVAM6if";
    expect(annotationOf(ISS)?.label).toBe("issuer-like allocation pattern, inferred");
    expect(isService(ISS)).toBe(false);
    const f = facts([0, 1, 2].map((i) => holder(i, { funder: ISS, root: ISS, hops: [ISS] })));
    const fx = factsV11(f);
    expect(fx.holders.every((h) => h.kind === "person")).toBe(true);
  });
  it("every registry entry with engine effect has a public source URL or an on-chain rule", () => {
    for (const s of registry().data.services) {
      if (s.effect === "annotation") continue;
      expect(s.category === "exchange" ? !!s.sourceUrl : s.category === "service").toBe(true);
    }
  });
});
