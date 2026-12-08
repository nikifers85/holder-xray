import "../env";
import fs from "node:fs";
import { getDb, kvGet } from "../../src/lib/db";
import { exposureAsOf } from "../../src/lib/analysis";
import { rng } from "../../src/lib/stats";
import type { Report } from "../../src/lib/scan";
import { firstActivity } from "../../src/lib/engine/v11";
// Manual-review sample for the v1.1 re-audit: 30 merging links per type (seed 20261208), uniform over
// links (each non-first member of a group is one link to the group's first member). Dumps the facts a
// reviewer needs; the verdicts are written by hand in docs/AUDIT-v1.1-sample.md.
const T0 = Date.parse("2026-12-07T10:53:55.877Z");
const ctrl = new Set(process.argv.slice(3));
const links: { type: string; r: Report; a: string; b: string; via: string | null; size: number; text: string }[] = [];
for (const { json } of getDb().prepare("SELECT json FROM snapshots WHERE mint LIKE '%:baseline' AND day='t0'").all() as { json: string }[]) {
  const r = JSON.parse(json) as Report;
  if (ctrl.has(r.mint)) continue;
  const ex = exposureAsOf(r, T0, "v1.1");
  const by = new Map(r.holders.map((h) => [h.address, h]));
  for (const g of ex.groupsUsed) {
    if (g.confidence === "weak" || g.id.startsWith("X-")) continue;
    let type: string = g.signal;
    if (g.signal === "S1") type = g.members.some((m) => (by.get(m)?.funding?.hops.length || 0) > 1) ? "S1-relay" : "S1-direct";
    if (g.signal === "S2") type = g.via ? "S2-common-sender" : "S2-direct";
    for (const m of g.members.slice(1)) links.push({ type, r, a: g.members[0], b: m, via: g.via, size: g.members.length, text: g.evidence.text });
  }
}
const rand = rng(20261208);
const out: string[] = [];
const iso = (t?: number | null) => (t ? new Date(t * 1000).toISOString().slice(0, 16) : "?");
const prof = (a: string | null) => { if (!a) return ""; const p = kvGet<{ kind: string; sigs: number; spanDays: number | null }>("address_kind", a); return p ? `${p.kind} ${p.sigs}tx/${p.spanDays?.toFixed(1)}d` : "unprofiled"; };
for (const type of ["S1-relay", "S1-direct", "S2-direct", "S2-common-sender", "S3"]) {
  const pool = links.filter((l) => l.type === type);
  const pick: typeof pool = [];
  const idx = pool.map((_, i) => i);
  for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  for (const i of idx.slice(0, 30)) pick.push(pool[i]);
  out.push(`\n### ${type} (${pool.length} links in the cohort, ${pick.length} sampled)`);
  pick.forEach((l, k) => {
    const by = new Map(l.r.holders.map((h) => [h.address, h]));
    const d = (w: string) => {
      const h = by.get(w)!;
      const f = h.funding;
      const tin = l.r.evidence?.transfers.filter((t) => t.holder === w && t.direction === "in").sort((x, y) => x.ts - y.ts)[0];
      const tout = l.r.evidence?.transfers.filter((t) => t.holder === w && t.direction === "out").length || 0;
      return `${w.slice(0, 6)} ${h.pct.toFixed(3)}% buys=${h.pnl?.buys ?? "?"} sells=${h.pnl?.sells ?? "?"} fund=${f ? `${f.funder.slice(0, 6)}${f.hops.length > 1 ? `>${f.root.slice(0, 6)}(${f.hops.length - 1}relay)` : ""} ${iso(f.ts)} ${(f.lamports / 1e9).toFixed(3)}SOL new=${firstActivity(w)}` : "none"} tokIn=${tin ? `${tin.counterparty.slice(0, 6)} ${iso(tin.ts)} ${tin.amount.toFixed(0)}` : "-"} outTx=${tout}`;
    };
    out.push(`${k + 1}. ${l.r.token.symbol} ${l.r.mint.slice(0, 6)} size=${l.size} via=${l.via?.slice(0, 8) ?? "-"} ${prof(l.via && !l.via.startsWith("block") ? l.via : null)}\n   A ${d(l.a)}\n   B ${d(l.b)}`);
  });
}
fs.writeFileSync(process.argv[2], out.join("\n"));
console.log(out.length);
