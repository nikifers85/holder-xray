import "../env";
import { getDb } from "../../src/lib/db";
import type { Report } from "../../src/lib/scan";
const rows = getDb().prepare("SELECT json FROM snapshots WHERE mint LIKE '%:baseline'").all() as { json: string }[];
for (const r of rows.map((x) => JSON.parse(x.json) as Report).sort((a, b) => a.token.symbol.localeCompare(b.token.symbol))) {
  const ps = r.holders.filter((h) => h.kind === "person");
  const roots = new Map<string, number>(), funders = new Map<string, number>(), kinds = new Map<string, number>(), notes = new Map<string, number>();
  const ts: number[] = [];
  for (const h of ps) {
    if (h.funding) { roots.set(h.funding.root, (roots.get(h.funding.root) || 0) + 1); funders.set(h.funding.funder, (funders.get(h.funding.funder) || 0) + 1); kinds.set(`${h.funding.rootKind}:${h.funding.hops.length}`, (kinds.get(`${h.funding.rootKind}:${h.funding.hops.length}`) || 0) + 1); if (h.funding.ts) ts.push(h.funding.ts); }
    const n = (h.fundingNote || h.funding?.rootNote || "").slice(0, 50); if (n) notes.set(n, (notes.get(n) || 0) + 1);
  }
  ts.sort();
  const top = (m: Map<string, number>, k = 2) => [...m].sort((a, b) => b[1] - a[1]).slice(0, k).map(([a, c]) => `${a.slice(0, 8)}×${c}`).join(",");
  console.log(`${r.token.symbol.padEnd(8)} ${r.mint.slice(0, 6)} roots=${roots.size} [${top(roots)}] funders=${funders.size} [${top(funders)}] kinds=${top(kinds, 3)} span=${ts.length ? new Date(ts[0] * 1000).toISOString().slice(0, 16) + "→" + new Date(ts[ts.length - 1] * 1000).toISOString().slice(5, 16) : "-"} facts=${r.facts.transfers}t/${r.facts.launchTrades}l notes=${top(notes, 2)}`);
}
