// Raw evidence for reports scanned before the report stored it (A2, 7-dic): rebuilt from the local
// HTTP cache and the address cache only. No API is called. A rebuilt report is checked against the
// link groups the engine produced at scan time.
import { getDb, kvGet } from "./db";
import { isOnCurve } from "./base58";
import { BURN, EXCHANGES, POOL_AUTHORITIES } from "./services";
import { buildLinkGroups } from "./engine/links";
import type { LinkGroup, TokenTransferFact, TradeFact } from "./engine/types";
import { factsFromReport, type Report } from "./scan";

const NET = "cg:/onchain/networks/solana";

interface CgTransfer { attributes: { direction: "in" | "out"; from_address: string; to_address: string; amount: string; block_timestamp: string; tx_hash: string } }
interface CgTrade { attributes: { tx_from_address: string; block_number: number; block_timestamp: string; kind: "buy" | "sell"; volume_in_usd: string; tx_hash: string } }

/** Latest cached body for keys matching `like` that was fetched no later than `before` (ms). */
function cachedBodies(like: string, before: number): { key: string; body: string; fetched_at: number }[] {
  return getDb().prepare("SELECT key, body, fetched_at FROM http_cache WHERE key LIKE ? AND fetched_at <= ? ORDER BY fetched_at DESC").all(like, before) as {
    key: string; body: string; fetched_at: number;
  }[];
}

function kindFromCache(addr: string): "wallet" | "service" | "bridge" | "unknown" {
  if (EXCHANGES[addr] || POOL_AUTHORITIES[addr] || BURN[addr]) return "service";
  if (!isOnCurve(addr)) return "service";
  const p = kvGet<{ kind: string }>("address_kind", addr);
  if (!p) return "unknown";
  if (p.kind === "wallet") return "wallet";
  if (p.kind === "bridge") return "bridge";
  return "service";
}

export function groupSignature(groups: LinkGroup[]): string {
  return groups
    .map((g) => `${g.signal}:${g.confidence}:${[...g.members].sort().join(",")}`)
    .sort()
    .join("|");
}

export function evidenceFromCache(report: Report): NonNullable<Report["evidence"]> {
  const before = report.generatedAt;
  const persons = report.holders.filter((h) => h.kind === "person" && h.source === "coingecko").slice(0, 40);
  const transfers: TokenTransferFact[] = [];
  let missing = 0;
  for (const h of persons) {
    // The scan's own response is the latest one fetched before the report was written.
    const rows = cachedBodies(`${NET}/wallets/${h.address}/transfers?token=${report.mint}&%`, before);
    if (!rows.length) {
      missing++;
      continue;
    }
    for (const x of (JSON.parse(rows[0].body).data || []) as CgTransfer[]) {
      const a = x.attributes;
      const cp = a.direction === "in" ? a.from_address : a.to_address;
      if (!cp || cp === h.address) continue;
      transfers.push({ holder: h.address, counterparty: cp, direction: a.direction, amount: Number(a.amount), ts: Date.parse(a.block_timestamp) / 1000, tx: a.tx_hash });
    }
  }
  const launchTrades: TradeFact[] = [];
  const lt = report.facts.launchTs;
  if (lt) {
    const rows = cachedBodies(`${NET}/tokens/${report.mint}/trades/range?from=${lt - 5}&to=${lt + 120}&per_page=300%`, before);
    const seen = new Set<string>();
    for (const r of rows) {
      if (seen.has(r.key)) continue;
      seen.add(r.key);
      for (const x of (JSON.parse(r.body).data || []) as CgTrade[]) {
        const a = x.attributes;
        launchTrades.push({ wallet: a.tx_from_address, block: a.block_number, ts: Date.parse(a.block_timestamp) / 1000, kind: a.kind, volumeUsd: Number(a.volume_in_usd), tx: a.tx_hash });
      }
    }
  }
  const counterpartyKinds: Record<string, "wallet" | "service" | "bridge" | "unknown"> = {};
  const senderCount = new Map<string, number>();
  for (const t of transfers) if (t.direction === "in") senderCount.set(t.counterparty, (senderCount.get(t.counterparty) || 0) + 1);
  const holderSet = new Set(report.holders.map((h) => h.address));
  for (const [addr, c] of senderCount) if (c >= 2 && !holderSet.has(addr)) counterpartyKinds[addr] = kindFromCache(addr);

  const ev = { transfers, launchTrades, counterpartyKinds, source: "cache-backfill" as const };
  // Check: the v1 engine on the rebuilt facts must give the groups stored at scan time.
  const rebuilt = buildLinkGroups({ ...factsFromReport({ ...report, evidence: ev }) });
  const same = groupSignature(rebuilt) === groupSignature(report.groups);
  const counts = `transfers ${transfers.length}/${report.facts.transfers}, launch trades ${launchTrades.length}/${report.facts.launchTrades}`;
  return { ...ev, check: `${same ? "groups-match" : "groups-differ"}; ${counts}${missing ? `; ${missing} wallets without cached transfers` : ""}` };
}
