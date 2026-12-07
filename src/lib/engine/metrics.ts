import { buildEntities, DEFAULT_OPTIONS, NEW_WALLET_DAYS, OVERHANG_MULTIPLE, type EngineOptions, type EntityResult } from "./entities";
import type { Holder, LinkGroup, ScanFacts } from "./types";

export interface Metrics {
  naiveTop10: number; // top-10 wallets of the population, % of supply
  realTop10: number; // top-10 units (entities merged), % of supply
  hiddenConcentration: number; // realTop10 - naiveTop10, a lower bound
  cgTop10: number | null; // CoinGecko's own top_10 figure (all holders, incl. LP)
  largestEntity: { id: string; pct: number; wallets: number } | null;
  linkedPct: number; // supply in wallets that belong to a multi-wallet entity
  linkedWallets: number;
  newWalletPct: number | null; // supply in wallets first funded <= NEW_WALLET_DAYS ago (null if not traceable)
  newWallets: number | null;
  nonPersonPct: number; // LP, exchanges, programs, burn
  analyzedPct: number; // supply covered by the holders we analyzed
  holdersAnalyzed: number;
  personsAnalyzed: number;
  traced: number; // persons whose first funding was found
  fundingAvailable: boolean;
  overhang: number | null; // value held by units at >= 3x / pool liquidity
  overhangUsd: number | null;
}

export function computeMetrics(facts: ScanFacts, res: EntityResult, opts: EngineOptions = DEFAULT_OPTIONS): Metrics {
  const pop = facts.holders.filter((h) => opts.includeNonPersons || h.kind === "person");
  const persons = facts.holders.filter((h) => h.kind === "person");
  const naiveTop10 = round2(top(pop.map((h) => h.pct), 10));
  const realTop10 = round2(top(res.units.map((u) => u.pct), 10));
  const largest = res.entities[0] || null;
  const linked = res.entities.flatMap((e) => e.members);
  const byAddr = new Map(facts.holders.map((h) => [h.address, h]));
  const fundingAvailable = persons.some((h) => h.fundingStatus !== "unavailable");
  const cutoff = facts.now / 1000 - NEW_WALLET_DAYS * 86400;
  const newOnes = persons.filter((h) => h.funding?.ts && h.funding.ts >= cutoff);

  // Overhang: every unit (an entity, or a single wallet) whose average entry is >= 3x below price.
  let overUsd = 0;
  let anyEcon = false;
  for (const u of res.units) {
    const hs = u.members.map((m) => byAddr.get(m)!).filter(Boolean);
    const e = u.isEntity ? res.entities.find((x) => x.id === u.id)!.economics : econSingle(hs[0], facts.priceUsd);
    if (e.multiple === null) continue;
    anyEcon = true;
    if (e.multiple >= OVERHANG_MULTIPLE) overUsd += hs.reduce((s, h) => s + (h.valueUsd || 0), 0);
  }

  return {
    naiveTop10,
    realTop10,
    hiddenConcentration: round2(Math.max(0, realTop10 - naiveTop10)),
    cgTop10: facts.cgTop10Pct,
    largestEntity: largest ? { id: largest.id, pct: round2(largest.pct), wallets: largest.members.length } : null,
    linkedPct: round2(linked.reduce((s, a) => s + (byAddr.get(a)?.pct || 0), 0)),
    linkedWallets: linked.length,
    newWalletPct: fundingAvailable ? round2(newOnes.reduce((s, h) => s + h.pct, 0)) : null,
    newWallets: fundingAvailable ? newOnes.length : null,
    nonPersonPct: round2(facts.holders.filter((h) => h.kind !== "person").reduce((s, h) => s + h.pct, 0)),
    analyzedPct: round2(facts.holders.reduce((s, h) => s + h.pct, 0)),
    holdersAnalyzed: facts.holders.length,
    personsAnalyzed: persons.length,
    traced: persons.filter((h) => h.fundingStatus === "found").length,
    fundingAvailable,
    overhang: anyEcon && facts.liquidityUsd ? round2(overUsd / facts.liquidityUsd) : null,
    overhangUsd: anyEcon ? Math.round(overUsd) : null,
  };
}

function econSingle(h: Holder | undefined, price: number | null) {
  const avg = h?.pnl?.avgBuyUsd ?? null;
  return { multiple: avg && avg > 0 && price ? price / avg : null };
}

function top(values: number[], n: number): number {
  return [...values].sort((a, b) => b - a).slice(0, n).reduce((s, v) => s + v, 0);
}

export const round2 = (x: number) => Math.round(x * 100) / 100;

export function analyze(facts: ScanFacts, groups: LinkGroup[], opts: EngineOptions = DEFAULT_OPTIONS) {
  const res = buildEntities(facts, groups, opts);
  return { ...res, metrics: computeMetrics(facts, res, opts) };
}
