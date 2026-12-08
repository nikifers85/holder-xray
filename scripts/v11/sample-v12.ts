import "../env";
import fs from "node:fs";
import { getDb } from "../../src/lib/db";
import { exposureAsOf } from "../../src/lib/analysis";
import { rng } from "../../src/lib/stats";
import type { Report } from "../../src/lib/scan";
import { firstActivity, isMultiTokenTrader } from "../../src/lib/engine/v11";
// v1.2 audit: links that merge through two independent signals WITHOUT a merging S1 link between the two
// wallets. 30 sampled (seed 20261209), facts dumped for manual review (docs/AUDIT-v1.2.md).
const T0 = Date.parse("2026-12-07T10:53:55.877Z");
const ctrl = new Set(process.argv.slice(3));
const links: { r: Report; a: string; b: string; pair: string; texts: string[] }[] = [];
let tokens = 0;
for (const { json } of getDb().prepare("SELECT json FROM snapshots WHERE mint LIKE '%:baseline' AND day='t0'").all() as { json: string }[]) {
  const r = JSON.parse(json) as Report;
  if (ctrl.has(r.mint)) continue;
  const ex = exposureAsOf(r, T0, "v1.2");
  const s1 = ex.groupsUsed.filter((g) => g.signal === "S1" && g.confidence !== "weak" && !g.id.startsWith("X-"));
  const byId = new Map(ex.groupsUsed.map((g) => [g.id, g]));
  let any = false;
  for (const x of ex.groupsUsed.filter((g) => g.id.startsWith("X-"))) {
    const ids = x.id.slice(2).split("-").reduce<string[]>((acc, part, i, arr) => (i % 2 === 0 ? [...acc, `${part}-${arr[i + 1]}`] : acc), []);
    const [ga, gb] = ids.map((i) => byId.get(i));
    const pair = [ga?.signal, gb?.signal].sort().join("+");
    for (const m of x.members.slice(1)) {
      if (s1.some((g) => g.members.includes(x.members[0]) && g.members.includes(m))) continue;
      links.push({ r, a: x.members[0], b: m, pair, texts: [ga?.evidence.text || "", gb?.evidence.text || ""] });
      any = true;
    }
  }
  if (any) tokens++;
}
const rand = rng(20261209);
const idx = links.map((_, i) => i);
for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
const iso = (t?: number | null) => (t ? new Date(t * 1000).toISOString().slice(0, 16) : "?");
const out = [`two-signal links without S1: ${links.length} in ${tokens} tokens; by pair: ${JSON.stringify(links.reduce<Record<string, number>>((a, l) => ((a[l.pair] = (a[l.pair] || 0) + 1), a), {}))}`];
idx.slice(0, 30).forEach((i, k) => {
  const l = links[i];
  const by = new Map(l.r.holders.map((h) => [h.address, h]));
  const d = (w: string) => {
    const h = by.get(w)!;
    const f = h.funding;
    const tin = l.r.evidence?.transfers.filter((t) => t.holder === w && t.direction === "in").sort((x, y) => x.ts - y.ts)[0];
    return `${w.slice(0, 6)}${isMultiTokenTrader(w) ? "(MTT)" : ""} ${h.pct.toFixed(3)}% amt=${h.amount.toFixed(0)} buys=${h.pnl?.buys ?? "?"} sells=${h.pnl?.sells ?? "?"} fund=${f ? `${f.funder.slice(0, 6)}${f.hops.length > 1 ? `>${f.root.slice(0, 6)}` : ""} ${iso(f.ts)} ${(f.lamports / 1e9).toFixed(3)}SOL ${f.rootKind} new=${firstActivity(w)}` : "none"} tokIn=${tin ? `${tin.counterparty.slice(0, 6)} ${iso(tin.ts)} ${tin.amount.toFixed(0)}` : "-"}`;
  };
  out.push(`${k + 1}. ${l.r.token.symbol} ${l.r.mint.slice(0, 6)} ${l.pair}\n   ${l.texts.join(" | ")}\n   A ${d(l.a)}\n   B ${d(l.b)}`);
});
fs.writeFileSync(process.argv[2], out.join("\n"));
console.log(out[0]);
