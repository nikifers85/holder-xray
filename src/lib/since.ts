// "Since this scan": what happened to the market and to each entity's balance after a scan, built only from
// stored daily snapshots (CoinGecko market + top holders, on-chain entity balances) and the exit
// classification job (CoinGecko wallet trades and transfers). No API calls at page load.
import { getDb } from "./db";
import { evaluate, type Report } from "./scan";

export interface MarketPoint { at: number; priceUsd: number | null; fdvUsd: number | null; liquidityUsd: number | null; holderCount: number | null; volume24hUsd?: number | null }
export interface ExitBreakdown {
  /** Token units that left the entity's wallets in the window, split by where they went. */
  soldOnDex: number;
  /** Part of soldOnDex: sent to one of the token's pools in a transaction CoinGecko does not list as a trade. */
  toPool: number;
  toSameEntity: number;
  toOwnFundingPath: number;
  toLinkedHolders: number;
  toOtherWallets: number;
  unexplained: number;
  recipients: number;
  walletsChecked: number;
  /** Wallets whose balance fell by >= 10 % or left the visible top holders. */
  walletsMoved?: number;
  from: number;
  to: number;
}
export interface EntitySince {
  id: string;
  wallets: number;
  scanAmount: number;
  nowAmount: number | null;
  /** Wallets whose current balance is known (on-chain read or CoinGecko top holders). */
  known: number;
  nowAt: number | null;
  changePct: number | null;
  exits: ExitBreakdown | null;
}
export interface SinceScan { scan: MarketPoint; now: MarketPoint | null; entities: EntitySince[] }

interface SnapRow { takenAt: number; priceUsd: number | null; fdvUsd: number | null; liquidityUsd: number | null; holderCount: number | null; volume24hUsd?: number | null; top: { address: string; amount: number }[] }

function latest<T>(key: string, after: number): { day: string; value: T; takenAt: number } | null {
  const rows = getDb().prepare("SELECT day, taken_at, json FROM snapshots WHERE mint = ? AND day GLOB '[0-9][0-9][0-9][0-9]-*' ORDER BY day DESC LIMIT 3").all(key) as { day: string; taken_at: number; json: string }[];
  for (const r of rows) if (r.taken_at > after) return { day: r.day, value: JSON.parse(r.json) as T, takenAt: r.taken_at };
  return null;
}

export function exitsRow(mint: string): { at: number; scanAt?: number; entities: Record<string, ExitBreakdown> } | null {
  const r = getDb().prepare("SELECT json FROM snapshots WHERE mint = ? ORDER BY day DESC LIMIT 1").get(`${mint}:exits`) as { json: string } | undefined;
  return r ? JSON.parse(r.json) : null;
}

/** Current balance per wallet: the daily on-chain read when available, else CoinGecko's top holders. */
export function currentBalances(mint: string, after: number): { at: number; get: (a: string) => number | null } | null {
  const ent = latest<{ balances: Record<string, number | null> }>(`${mint}:entities`, after);
  const snap = latest<SnapRow>(mint, after);
  if (!ent && !snap) return null;
  const top = new Map((snap?.value.top || []).map((t) => [t.address, t.amount]));
  return {
    at: Math.max(ent?.takenAt ?? 0, snap?.takenAt ?? 0),
    get: (a) => {
      const b = ent?.value.balances[a];
      if (b !== undefined && b !== null) return b;
      return top.has(a) ? top.get(a)! : null;
    },
  };
}

export function sinceScan(report: Report, entitiesIn?: { id: string; members: string[] }[]): SinceScan | null {
  const snap = latest<SnapRow>(report.mint, report.generatedAt);
  const scan: MarketPoint = { at: report.generatedAt, priceUsd: report.market.priceUsd, fdvUsd: report.market.fdvUsd, liquidityUsd: report.market.liquidityUsd, holderCount: report.market.holderCount, volume24hUsd: report.market.volume24hUsd };
  if (!snap) return null;
  const now: MarketPoint = { at: snap.value.takenAt || snap.takenAt, priceUsd: snap.value.priceUsd, fdvUsd: snap.value.fdvUsd, liquidityUsd: snap.value.liquidityUsd, holderCount: snap.value.holderCount, volume24hUsd: snap.value.volume24hUsd ?? null };
  const bal = currentBalances(report.mint, report.generatedAt);
  const by = new Map(report.holders.map((h) => [h.address, h]));
  const ex = exitsRow(report.mint);
  const ents = entitiesIn ?? evaluate(report, { highConfidenceOnly: false, includeNonPersons: false, engine: "v1.2" }).entities;
  const entities: EntitySince[] = ents.map((e) => {
    const scanAmount = e.members.reduce((s, m) => s + (by.get(m)?.amount || 0), 0);
    const nows = e.members.map((m) => bal?.get(m) ?? null);
    const known = nows.filter((x) => x !== null).length;
    // A total is only shown when every wallet's current balance is known.
    const nowAmount = bal && known === e.members.length ? nows.reduce((s: number, x) => s + (x || 0), 0) : null;
    return {
      id: e.id, wallets: e.members.length, scanAmount, nowAmount, known, nowAt: bal?.at ?? null,
      changePct: nowAmount !== null && scanAmount > 0 ? ((nowAmount - scanAmount) / scanAmount) * 100 : null,
      exits: ex && ex.scanAt === report.generatedAt ? ex.entities[e.id] ?? null : null,
    };
  });
  return { scan, now, entities };
}

export interface MovingEntity { mint: string; symbol: string; name: string; entity: EntitySince; scanAt: number }
let movingCache: { at: number; rows: MovingEntity[] } | null = null;
/** Cohort entities (>= 3 wallets) whose balance fell by >= 50 % after the baseline scan and whose exits are classified. */
export function entitiesOnTheMove(mints: string[], load: (mint: string) => Report | null): MovingEntity[] {
  if (movingCache && Date.now() - movingCache.at < 10 * 60_000) return movingCache.rows;
  const rows: MovingEntity[] = [];
  for (const mint of mints) {
    const ex = exitsRow(mint);
    if (!ex || !Object.keys(ex.entities).length) continue;
    const rep = load(mint);
    if (!rep || ex.scanAt !== rep.generatedAt) continue;
    const s = sinceScan(rep);
    for (const e of s?.entities || []) {
      if (e.wallets >= 3 && e.exits && e.changePct !== null && e.changePct <= -50) rows.push({ mint, symbol: rep.token.symbol, name: rep.token.name, entity: e, scanAt: rep.generatedAt });
    }
  }
  rows.sort((a, b) => b.entity.wallets - a.entity.wallets || (a.entity.changePct ?? 0) - (b.entity.changePct ?? 0));
  movingCache = { at: Date.now(), rows };
  return rows;
}
