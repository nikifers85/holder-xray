import { describe, expect, it } from "vitest";
import { buildLinkGroups } from "@/lib/engine/links";
import { analyze } from "@/lib/engine/metrics";
import { buildSummary, validateSummary } from "@/lib/engine/summary";
import type { FundingFact, Holder, ScanFacts } from "@/lib/engine/types";
import { isOnCurve, b58decode, b58encode } from "@/lib/base58";

// Synthetic fixtures: these addresses and numbers exist only in tests.
const A = (i: number) => `Wallet${String(i).padStart(3, "0")}`;
const NOW = Date.UTC(2026, 11, 7) ;
const T0 = NOW / 1000 - 30 * 86400;

function fund(root: string, ts: number, opts: Partial<FundingFact> = {}): FundingFact {
  return { funder: root, root, hops: [root], rootKind: "wallet", rootNote: "", lamports: 1e8, ts, signature: `sig-${root}-${ts}`, ...opts };
}

function holder(i: number, pct: number, extra: Partial<Holder> = {}): Holder {
  return {
    address: A(i), rank: i, amount: pct * 1e6, pct, valueUsd: pct * 1000, source: "coingecko", label: null,
    kind: "person", kindReason: "wallet", pnl: null, funding: null, fundingStatus: "unknown", ...extra,
  };
}

function facts(holders: Holder[], extra: Partial<ScanFacts> = {}): ScanFacts {
  return {
    mint: "Mint", symbol: "TST", name: "Test", priceUsd: 1, liquidityUsd: 1000, totalSupply: 1e8, holderCount: 100, cgTop10Pct: null,
    holders, transfers: [], launchTrades: [], launchTs: null, walletTrades: [], counterpartyKinds: {}, previous: null, now: NOW, ...extra,
  };
}

describe("S1 same first funder", () => {
  it("groups wallets funded by the same root within 24 h as high confidence", () => {
    const hs = [
      holder(1, 10, { funding: fund("Root1", T0), fundingStatus: "found" }),
      holder(2, 8, { funding: fund("Root1", T0 + 3600), fundingStatus: "found" }),
      holder(3, 5),
    ];
    const g = buildLinkGroups(facts(hs));
    expect(g).toHaveLength(1);
    expect(g[0].signal).toBe("S1");
    expect(g[0].confidence).toBe("high");
    expect(g[0].members.sort()).toEqual([A(1), A(2)]);
  });

  it("is medium when the fundings are more than 24 h apart", () => {
    const hs = [
      holder(1, 10, { funding: fund("Root1", T0), fundingStatus: "found" }),
      holder(2, 8, { funding: fund("Root1", T0 + 3 * 86400), fundingStatus: "found" }),
    ];
    expect(buildLinkGroups(facts(hs))[0].confidence).toBe("medium");
  });

  it("never links through a service root", () => {
    const hs = [
      holder(1, 10, { funding: fund("Binance", T0, { rootKind: "service" }), fundingStatus: "found" }),
      holder(2, 8, { funding: fund("Binance", T0 + 60, { rootKind: "service" }), fundingStatus: "found" }),
    ];
    expect(buildLinkGroups(facts(hs))).toHaveLength(0);
  });

  it("does not group unknown funders", () => {
    const hs = [holder(1, 10), holder(2, 8)];
    expect(buildLinkGroups(facts(hs))).toHaveLength(0);
  });

  it("includes the root when the root is itself a holder", () => {
    const hs = [holder(1, 10), holder(2, 8, { funding: fund(A(1), T0), fundingStatus: "found" })];
    const g = buildLinkGroups(facts(hs));
    expect(g[0].members.sort()).toEqual([A(1), A(2)]);
  });

  it("ignores non-person holders", () => {
    const hs = [
      holder(1, 10, { kind: "lp", funding: fund("Root1", T0), fundingStatus: "found" }),
      holder(2, 8, { funding: fund("Root1", T0), fundingStatus: "found" }),
    ];
    expect(buildLinkGroups(facts(hs))).toHaveLength(0);
  });
});

describe("S2 token transfers", () => {
  it("links two holders that transferred the token between them", () => {
    const hs = [holder(1, 10), holder(2, 8)];
    const f = facts(hs, { transfers: [{ holder: A(1), counterparty: A(2), direction: "out", amount: 5, ts: T0, tx: "tx1" }] });
    const g = buildLinkGroups(f);
    expect(g).toHaveLength(1);
    expect(g[0]).toMatchObject({ signal: "S2", confidence: "medium" });
  });

  it("groups holders that received the token from the same non-service wallet", () => {
    const hs = [holder(1, 10), holder(2, 8), holder(3, 4)];
    const f = facts(hs, {
      transfers: [
        { holder: A(1), counterparty: "Sender", direction: "in", amount: 5, ts: T0, tx: "t1" },
        { holder: A(2), counterparty: "Sender", direction: "in", amount: 5, ts: T0, tx: "t2" },
        { holder: A(3), counterparty: "PoolAuth", direction: "in", amount: 5, ts: T0, tx: "t3" },
      ],
      counterpartyKinds: { Sender: "wallet", PoolAuth: "service" },
    });
    const g = buildLinkGroups(f);
    expect(g).toHaveLength(1);
    expect(g[0].members.sort()).toEqual([A(1), A(2)]);
  });

  it("does not group through a sender of unknown kind", () => {
    const hs = [holder(1, 10), holder(2, 8)];
    const f = facts(hs, {
      transfers: [
        { holder: A(1), counterparty: "X", direction: "in", amount: 5, ts: T0, tx: "t1" },
        { holder: A(2), counterparty: "X", direction: "in", amount: 5, ts: T0, tx: "t2" },
      ],
    });
    expect(buildLinkGroups(f)).toHaveLength(0);
  });
});

describe("S3 and S4", () => {
  it("groups launch-block buyers (S3) but not later buyers", () => {
    const hs = [holder(1, 10), holder(2, 8), holder(3, 4)];
    const f = facts(hs, {
      launchTrades: [
        { wallet: A(1), block: 100, ts: T0, kind: "buy", volumeUsd: 1, tx: "a" },
        { wallet: A(2), block: 101, ts: T0, kind: "buy", volumeUsd: 1, tx: "b" },
        { wallet: A(3), block: 110, ts: T0, kind: "buy", volumeUsd: 1, tx: "c" },
      ],
    });
    const g = buildLinkGroups(f);
    expect(g).toHaveLength(1);
    expect(g[0].members.sort()).toEqual([A(1), A(2)]);
  });

  it("S4 alone is weak and does not merge; with a medium signal on the same pair it becomes high", () => {
    const trades = [1, 2, 3].flatMap((b) => [
      { wallet: A(1), block: b, ts: NOW / 1000, kind: "buy" as const, volumeUsd: 1, tx: `x${b}` },
      { wallet: A(2), block: b, ts: NOW / 1000, kind: "buy" as const, volumeUsd: 1, tx: `y${b}` },
    ]);
    const hs = [holder(1, 10), holder(2, 8), holder(3, 1)];
    const weak = facts(hs, { walletTrades: trades });
    const g1 = buildLinkGroups(weak);
    expect(g1.map((g) => g.confidence)).toEqual(["weak"]);
    expect(analyze(weak, g1).entities).toHaveLength(0);

    const both = facts(
      [holder(1, 10, { funding: fund("R", T0), fundingStatus: "found" }), holder(2, 8, { funding: fund("R", T0 + 5 * 86400), fundingStatus: "found" }), holder(3, 1)],
      { walletTrades: trades },
    );
    const g2 = buildLinkGroups(both);
    const hi = analyze(both, g2, { highConfidenceOnly: true, includeNonPersons: false });
    expect(hi.entities).toHaveLength(1); // corroborated S1 (medium) + S4 (weak) = high
  });
});

describe("entity confidence", () => {
  it("is high when high links alone connect every member, medium otherwise", () => {
    const hs = [
      holder(1, 10, { funding: fund("R", T0), fundingStatus: "found" }),
      holder(2, 8, { funding: fund("R", T0 + 60), fundingStatus: "found" }),
      holder(3, 5),
    ];
    const f = facts(hs, { transfers: [{ holder: A(2), counterparty: A(3), direction: "out", amount: 1, ts: T0, tx: "t" }] });
    const r = analyze(f, buildLinkGroups(f));
    expect(r.entities).toHaveLength(1);
    expect(r.entities[0].members).toHaveLength(3);
    expect(r.entities[0].confidence).toBe("medium"); // wallet 3 only joins through a medium S2 link
    const f2 = facts(hs.slice(0, 2), { transfers: [{ holder: A(1), counterparty: A(2), direction: "out", amount: 1, ts: T0, tx: "t" }] });
    expect(analyze(f2, buildLinkGroups(f2)).entities[0].confidence).toBe("high");
  });
});

describe("entities and metrics", () => {
  const hs = [
    holder(1, 4, { funding: fund("R", T0), fundingStatus: "found" }),
    holder(2, 4, { funding: fund("R", T0 + 60), fundingStatus: "found" }),
    holder(3, 4, { funding: fund("R", T0 + 120), fundingStatus: "found" }),
    ...Array.from({ length: 12 }, (_, i) => holder(10 + i, 3 - i * 0.1)),
    holder(99, 20, { kind: "lp", label: "LP" }),
  ];
  const f = facts(hs);
  const g = buildLinkGroups(f);
  const r = analyze(f, g);

  it("merges linked wallets into one entity and excludes the LP from the population", () => {
    expect(r.entities).toHaveLength(1);
    expect(r.entities[0].members).toHaveLength(3);
    expect(r.entities[0].pct).toBeCloseTo(12);
    expect(r.units.some((u) => u.id === A(99))).toBe(false);
  });

  it("real top-10 >= naive top-10 and hidden concentration is their difference", () => {
    const naive = [4, 4, 4, 3, 2.9, 2.8, 2.7, 2.6, 2.5, 2.4].reduce((a, b) => a + b, 0);
    const real = [12, 3, 2.9, 2.8, 2.7, 2.6, 2.5, 2.4, 2.3, 2.2].reduce((a, b) => a + b, 0);
    expect(r.metrics.naiveTop10).toBeCloseTo(naive, 2);
    expect(r.metrics.realTop10).toBeCloseTo(real, 2);
    expect(r.metrics.hiddenConcentration).toBeCloseTo(real - naive, 2);
    expect(r.metrics.linkedPct).toBeCloseTo(12);
    expect(r.metrics.nonPersonPct).toBeCloseTo(20);
  });

  it("including non-persons puts the LP back in the ranking", () => {
    const r2 = analyze(f, g, { highConfidenceOnly: false, includeNonPersons: true });
    expect(r2.units[0].id).toBe(A(99));
  });

  it("summary numbers match metrics", () => {
    const s = buildSummary("TST", r.metrics, r.entities);
    expect(s.sentences.length).toBeGreaterThanOrEqual(3);
    expect(s.sentences.length).toBeLessThanOrEqual(5);
    expect(validateSummary(s, r.metrics)).toEqual([]);
  });

  it("the validator catches a number that drifts from its metric", () => {
    const s = buildSummary("TST", r.metrics, r.entities);
    const bad = { ...s, sentences: s.sentences.map((x) => x.replace(/\d+\.\d%/, "99.9%")) };
    expect(validateSummary(bad, r.metrics).length).toBeGreaterThan(0);
  });

  it("overhang counts value held at >= 3x over the pool liquidity", () => {
    const hs2 = [
      holder(1, 10, { pnl: { avgBuyUsd: 0.2, buys: 1, sells: 0, unrealizedUsd: 1, unrealizedPct: 1, realizedUsd: 0 }, valueUsd: 500 }),
      holder(2, 8, { pnl: { avgBuyUsd: 0.9, buys: 1, sells: 0, unrealizedUsd: 1, unrealizedPct: 1, realizedUsd: 0 }, valueUsd: 400 }),
    ];
    const f2 = facts(hs2, { priceUsd: 1, liquidityUsd: 1000 });
    const m = analyze(f2, buildLinkGroups(f2)).metrics;
    expect(m.overhangUsd).toBe(500);
    expect(m.overhang).toBe(0.5);
  });
});

describe("base58 / curve", () => {
  it("round-trips", () => {
    const a = "129ScShkeudS3RmTvptewqQNsd6XGJk9LTmcHPz5NHXJ";
    expect(b58encode(b58decode(a))).toBe(a);
  });
  it("tells keypair wallets from PDAs", () => {
    expect(isOnCurve("129ScShkeudS3RmTvptewqQNsd6XGJk9LTmcHPz5NHXJ")).toBe(true); // signs transactions
    expect(isOnCurve("5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1")).toBe(false); // Raydium AMM authority PDA
  });
});
