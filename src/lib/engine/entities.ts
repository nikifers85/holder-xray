import type { Behavior, Entity, EntityEconomics, Holder, LinkGroup, ScanFacts, Signal } from "./types";

export interface EngineOptions {
  highConfidenceOnly: boolean;
  includeNonPersons: boolean;
  /** Which pairs of signals may corroborate each other (default: any two different signals, as in v1). */
  corroborate?: (a: LinkGroup, b: LinkGroup) => boolean;
}

export const DEFAULT_OPTIONS: EngineOptions = { highConfidenceOnly: false, includeNonPersons: false };
export const OVERHANG_MULTIPLE = 3;
export const NEW_WALLET_DAYS = 7;
export const BEHAVIOR_THRESHOLD = 0.05;

class UnionFind {
  parent = new Map<string, string>();
  find(x: string): string {
    if (!this.parent.has(x)) this.parent.set(x, x);
    let p = this.parent.get(x)!;
    if (p !== x) {
      p = this.find(p);
      this.parent.set(x, p);
    }
    return p;
  }
  union(a: string, b: string) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(rb, ra);
  }
}

/**
 * Two wallets linked by two independent signals are high confidence even if each signal alone is
 * medium (or weak). Returns synthetic high groups for those intersections.
 */
export function corroboratedGroups(groups: LinkGroup[], allow: (a: LinkGroup, b: LinkGroup) => boolean = () => true): LinkGroup[] {
  const out: LinkGroup[] = [];
  for (let i = 0; i < groups.length; i++) {
    for (let j = i + 1; j < groups.length; j++) {
      const a = groups[i];
      const b = groups[j];
      if (a.signal === b.signal || !allow(a, b)) continue;
      const shared = a.members.filter((m) => b.members.includes(m));
      if (shared.length < 2) continue;
      out.push({
        id: `X-${a.id}-${b.id}`,
        signal: a.signal,
        members: shared,
        via: null,
        confidence: "high",
        evidence: { signal: a.signal, text: `Corroborated by two independent signals (${a.signal} and ${b.signal}).`, txs: [], accounts: [] },
      });
    }
  }
  return out;
}

export interface EntityResult {
  entities: Entity[]; // multi-wallet entities only, largest first
  units: Unit[]; // every holder unit in the population (entities + single wallets), largest first
  groupsUsed: LinkGroup[];
}

export interface Unit {
  id: string;
  members: string[];
  pct: number;
  isEntity: boolean;
}

export function buildEntities(facts: ScanFacts, groups: LinkGroup[], opts: EngineOptions = DEFAULT_OPTIONS): EntityResult {
  const population = facts.holders.filter((h) => opts.includeNonPersons || h.kind === "person");
  const inPop = new Set(population.map((h) => h.address));
  const extra = corroboratedGroups(groups, opts.corroborate);
  const all = [...groups, ...extra];
  const merging = all.filter((g) => (opts.highConfidenceOnly ? g.confidence === "high" : g.confidence !== "weak"));
  const uf = new UnionFind();
  for (const h of population) uf.find(h.address);
  const usedBy = new Map<string, LinkGroup[]>();
  for (const g of merging) {
    const m = g.members.filter((x) => inPop.has(x));
    for (let i = 1; i < m.length; i++) uf.union(m[0], m[i]);
  }
  const comps = new Map<string, Holder[]>();
  for (const h of population) {
    const r = uf.find(h.address);
    const list = comps.get(r) || [];
    list.push(h);
    comps.set(r, list);
  }
  for (const g of merging) {
    const m = g.members.find((x) => inPop.has(x));
    if (!m) continue;
    const r = uf.find(m);
    const list = usedBy.get(r) || [];
    list.push(g);
    usedBy.set(r, list);
  }

  // An entity is "high" when its high-confidence links alone already connect all of its members.
  const ufHigh = new UnionFind();
  for (const g of all.filter((x) => x.confidence === "high")) {
    const m = g.members.filter((x) => inPop.has(x));
    for (let i = 1; i < m.length; i++) ufHigh.union(m[0], m[i]);
  }
  const multi = [...comps.entries()].filter(([, hs]) => hs.length > 1).sort((a, b) => sumPct(b[1]) - sumPct(a[1]));
  const entities: Entity[] = multi.map(([root, hs], i) => {
    const gs = usedBy.get(root) || [];
    const signals = [...new Set(gs.map((g) => g.signal))].sort() as Signal[];
    return {
      id: `E${i + 1}`,
      members: hs.sort((a, b) => b.pct - a.pct).map((h) => h.address),
      pct: sumPct(hs),
      amount: hs.reduce((s, h) => s + h.amount, 0),
      valueUsd: hs.every((h) => h.valueUsd !== null) ? hs.reduce((s, h) => s + (h.valueUsd || 0), 0) : null,
      confidence: new Set(hs.map((h) => ufHigh.find(h.address))).size === 1 ? "high" : "medium",
      signals,
      groups: gs.map((g) => g.id),
      economics: economics(hs, facts.priceUsd),
      behavior: behavior(hs, facts),
    };
  });
  const entityOf = new Map<string, string>();
  entities.forEach((e) => e.members.forEach((m) => entityOf.set(m, e.id)));
  const units: Unit[] = [
    ...entities.map((e) => ({ id: e.id, members: e.members, pct: e.pct, isEntity: true })),
    ...population.filter((h) => !entityOf.has(h.address)).map((h) => ({ id: h.address, members: [h.address], pct: h.pct, isEntity: false })),
  ].sort((a, b) => b.pct - a.pct);
  return { entities, units, groupsUsed: all };
}

const sumPct = (hs: Holder[]) => hs.reduce((s, h) => s + h.pct, 0);

export function economics(hs: Holder[], priceUsd: number | null): EntityEconomics {
  const withPnl = hs.filter((h) => h.pnl && h.pnl.avgBuyUsd !== null && h.pnl.avgBuyUsd > 0);
  const amtAll = hs.reduce((s, h) => s + h.amount, 0);
  const amtPnl = withPnl.reduce((s, h) => s + h.amount, 0);
  const avgEntryUsd = amtPnl > 0 ? withPnl.reduce((s, h) => s + h.amount * h.pnl!.avgBuyUsd!, 0) / amtPnl : null;
  const sumOrNull = (f: (h: Holder) => number | null) => {
    const vals = hs.map((h) => (h.pnl ? f(h) : null)).filter((v): v is number => v !== null);
    return vals.length ? vals.reduce((a, b) => a + b, 0) : null;
  };
  return {
    avgEntryUsd,
    multiple: avgEntryUsd && priceUsd ? priceUsd / avgEntryUsd : null,
    unrealizedUsd: sumOrNull((h) => h.pnl!.unrealizedUsd),
    realizedUsd: sumOrNull((h) => h.pnl!.realizedUsd),
    buys: sumOrNull((h) => h.pnl!.buys),
    sells: sumOrNull((h) => h.pnl!.sells),
    pnlCoverage: amtAll > 0 ? amtPnl / amtAll : 0,
  };
}

export function behavior(hs: Holder[], facts: ScanFacts): Behavior {
  const prev = facts.previous;
  if (prev && hs.every((h) => prev.amounts[h.address] !== undefined)) {
    const before = hs.reduce((s, h) => s + prev.amounts[h.address], 0);
    const now = hs.reduce((s, h) => s + h.amount, 0);
    if (before > 0) {
      const d = (now - before) / before;
      const state = d >= BEHAVIOR_THRESHOLD ? "accumulating" : d <= -BEHAVIOR_THRESHOLD ? "distributing" : "holding";
      return { state, basis: `balance change since snapshot ${prev.day}`, deltaPct: d * 100 };
    }
  }
  const members = new Set(hs.map((h) => h.address));
  const since = facts.now / 1000 - 7 * 86400;
  const trades = facts.walletTrades.filter((t) => members.has(t.wallet) && t.ts >= since);
  if (!facts.walletTrades.length && !hs.some((h) => h.pnl)) return { state: "unknown", basis: "no trade data", deltaPct: null };
  const buy = trades.filter((t) => t.kind === "buy").reduce((s, t) => s + t.volumeUsd, 0);
  const sell = trades.filter((t) => t.kind === "sell").reduce((s, t) => s + t.volumeUsd, 0);
  if (!trades.length) return { state: "holding", basis: "no DEX trades in the last 7 days", deltaPct: null };
  const state = buy > sell * 1.5 ? "accumulating" : sell > buy * 1.5 ? "distributing" : "holding";
  return { state, basis: `DEX trades in the last 7 days: bought $${Math.round(buy)}, sold $${Math.round(sell)}`, deltaPct: null };
}
