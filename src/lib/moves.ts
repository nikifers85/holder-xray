// "Entities on the move" (B4): change in the summed token balance of each multi-wallet entity between its
// baseline scan and the latest daily on-chain balance read (snapshots `${mint}:entities`). No API calls.
import { getDb } from "./db";
import { baselineReport } from "./analysis";

export interface Move { mint: string; symbol: string; name: string; entityId: string; wallets: number; before: number; after: number; change: number; day: string; pctBefore: number }

let cache: { at: number; rows: Move[] } | null = null;

export function entityMoves(minAbsChange = 0.1): Move[] {
  if (!cache || Date.now() - cache.at > 300_000) {
    const rows = getDb()
      .prepare("SELECT mint, day, json FROM snapshots WHERE mint LIKE '%:entities' ORDER BY day DESC")
      .all() as { mint: string; day: string; json: string }[];
    const latest = new Map<string, { day: string; json: string }>();
    for (const r of rows) if (!latest.has(r.mint)) latest.set(r.mint, r);
    const out: Move[] = [];
    for (const [key, snap] of latest) {
      const mint = key.slice(0, -":entities".length);
      const rep = baselineReport(mint);
      if (!rep) continue;
      const s = JSON.parse(snap.json) as { balances: Record<string, number | null>; entities: { id: string; members: string[] }[] };
      const amt = new Map(rep.holders.map((h) => [h.address, h]));
      for (const e of s.entities.filter((x) => x.members.length >= 2)) {
        // Only members with both readings count; an unknown balance is never assumed to be zero.
        const known = e.members.filter((m) => typeof s.balances[m] === "number" && amt.has(m));
        if (known.length < 2) continue;
        const before = known.reduce((t, m) => t + amt.get(m)!.amount, 0);
        const after = known.reduce((t, m) => t + (s.balances[m] as number), 0);
        if (before <= 0) continue;
        out.push({
          mint, symbol: rep.token.symbol, name: rep.token.name, entityId: e.id, wallets: known.length, before, after, change: after / before - 1, day: snap.day,
          pctBefore: known.reduce((t, m) => t + amt.get(m)!.pct, 0),
        });
      }
    }
    cache = { at: Date.now(), rows: out.sort((a, b) => Math.abs(b.change) - Math.abs(a.change)) };
  }
  return cache.rows.filter((m) => Math.abs(m.change) >= minAbsChange);
}
