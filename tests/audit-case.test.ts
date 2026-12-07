import { describe, expect, it } from "vitest";
import { buildLinkGroups } from "@/lib/engine/links";
import type { FundingFact, Holder, ScanFacts, TokenTransferFact, TradeFact } from "@/lib/engine/types";

// The SHAPE of the audit test case (docs/AUDIT-2026-12-07.md §3, UBF 6Yn9…): 40 holders with identical
// balances, each receiving the same 4 amounts from 4 senders used only once, no holder in the launch
// block, all funded by one root through one relay each. Addresses below are placeholders, not real ones.
const W = (i: number) => `Holder${String(i).padStart(2, "0")}`;
const NOW = Date.UTC(2026, 11, 7);
const LAUNCH = Date.UTC(2026, 11, 6, 9, 16, 9) / 1000;
const AMOUNTS = [5.498, 993.95, 99_419.29, 9_941_964.65];

function holders(withFunding: boolean): Holder[] {
  return Array.from({ length: 40 }, (_, i) => {
    const f: FundingFact = { funder: `Relay${i}`, root: "Root", hops: [`Relay${i}`, "Root"], rootKind: "wallet", rootNote: "reached through 1 relay wallet(s)", lamports: 1e8, ts: Date.UTC(2026, 10, 9, 18, 30) / 1000, signature: `f${i}` };
    return {
      address: W(i), rank: i + 1, amount: 10_042_383.388942, pct: 1.004, valueUsd: null, source: "coingecko", label: null, kind: "person", kindReason: "wallet",
      pnl: null, funding: withFunding ? f : null, fundingStatus: withFunding ? "found" : "unknown",
    } as Holder;
  });
}

function transfers(sharedSender = false): TokenTransferFact[] {
  const out: TokenTransferFact[] = [];
  for (let i = 0; i < 40; i++)
    AMOUNTS.forEach((amount, k) =>
      out.push({ holder: W(i), counterparty: sharedSender && i < 2 && k === 0 ? "SharedSender" : `Sender${i}-${k}`, direction: "in", amount, ts: LAUNCH + 720 + (k > 1 ? 300 : 0), tx: `t${i}-${k}` }),
    );
  return out;
}

const launchTrades: TradeFact[] = Array.from({ length: 11 }, (_, i) => ({ wallet: `Sniper${i}`, block: 1000 + (i % 3), ts: LAUNCH + i, kind: "buy", volumeUsd: 50, tx: `l${i}` }));

function facts(h: Holder[], extra: Partial<ScanFacts> = {}): ScanFacts {
  const kinds: ScanFacts["counterpartyKinds"] = { SharedSender: "wallet" };
  return {
    mint: "Mint", symbol: "UBF", name: "Case", priceUsd: 0.04, liquidityUsd: 2e5, totalSupply: 1e9, holderCount: 2030, cgTop10Pct: 10.04,
    holders: h, transfers: transfers(), launchTrades, launchTs: LAUNCH, walletTrades: [], counterpartyKinds: kinds, previous: null, now: NOW, ...extra,
  };
}

describe("audit case (S2/S3/S4 on the UBF shape)", () => {
  it("S2 does not fire when every holder received the token from its own one-time senders", () => {
    expect(buildLinkGroups(facts(holders(false))).filter((g) => g.signal === "S2")).toHaveLength(0);
  });
  it("S2 fires as soon as two holders share one ordinary sender", () => {
    const g = buildLinkGroups(facts(holders(false), { transfers: transfers(true) })).filter((x) => x.signal === "S2");
    expect(g).toHaveLength(1);
    expect(g[0].members.sort()).toEqual([W(0), W(1)]);
  });
  it("S3 does not fire when no holder bought in the launch block or the next one", () => {
    expect(buildLinkGroups(facts(holders(false))).filter((g) => g.signal === "S3")).toHaveLength(0);
  });
  it("S3 fires when two holders are among the launch-block buyers", () => {
    const lt = [...launchTrades, { wallet: W(3), block: 1000, ts: LAUNCH, kind: "buy" as const, volumeUsd: 50, tx: "x1" }, { wallet: W(4), block: 1001, ts: LAUNCH + 1, kind: "buy" as const, volumeUsd: 50, tx: "x2" }];
    const g = buildLinkGroups(facts(holders(false), { launchTrades: lt })).filter((x) => x.signal === "S3");
    expect(g[0].members.sort()).toEqual([W(3), W(4)]);
  });
  it("S4 needs trades: none here, so none fires; synchronized trades in >12-wallet blocks are ignored", () => {
    expect(buildLinkGroups(facts(holders(false))).filter((g) => g.signal === "S4")).toHaveLength(0);
    const wt = [1, 2, 3].flatMap((b) => Array.from({ length: 13 }, (_, i) => ({ wallet: W(i), block: 5000 + b, ts: LAUNCH + 3600 * b, kind: "sell" as const, volumeUsd: 10, tx: `s${b}-${i}` })));
    expect(buildLinkGroups(facts(holders(false), { walletTrades: wt })).filter((g) => g.signal === "S4")).toHaveLength(0);
  });
  it("S1 links all 40 through one root reached by relays, as in the audit", () => {
    const g = buildLinkGroups(facts(holders(true))).filter((x) => x.signal === "S1");
    expect(g).toHaveLength(1);
    expect(g[0].members).toHaveLength(40);
  });
});
