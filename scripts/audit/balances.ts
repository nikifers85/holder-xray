import "../env";
import { getDb } from "../../src/lib/db";
import type { Report } from "../../src/lib/scan";
// Near-equal balances: top-40 person wallets within ±5 % of the median person balance.
const reps = (getDb().prepare("SELECT json FROM snapshots WHERE mint LIKE '%:baseline' AND day='t0'").all() as { json: string }[]).map((r) => JSON.parse(r.json) as Report);
for (const r of reps) {
  const ps = r.holders.filter((h) => h.kind === "person");
  const a = ps.map((h) => h.amount).sort((x, y) => x - y);
  const med = a[a.length >> 1];
  const near = ps.filter((h) => Math.abs(h.amount / med - 1) <= 0.05).length;
  const exact = Math.max(...[...a.reduce((m, x) => m.set(x, (m.get(x) || 0) + 1), new Map<number, number>()).values()]);
  console.log(r.token.symbol.padEnd(8), r.mint.slice(0, 4), `near-equal ${near}/${ps.length}`, `exact ${exact}`, `median ${(ps.find((h) => h.amount === med)!.pct).toFixed(3)}%`);
}
