import "../env";
import { getDb } from "../../src/lib/db";
import { exposureAsOf } from "../../src/lib/analysis";
import type { EngineVersion, Report } from "../../src/lib/scan";
import { holderAxis } from "../../src/lib/payload";
// Same corroboration check as scripts/audit/precision-breakdown.ts (AUDIT §6-7), per engine and per link
// type of the entity: a linked wallet counts as corroborated when its entity shows >= 2 of 3 features the
// engine does not use (fundings within 10 min; >= 80 % same lamports; >= 80 % same balance or same
// 10-minute token arrival window). Also synthetic count and median linked share at T0.
const T0 = Date.parse("2026-12-07T10:53:55.877Z");
const reps = (getDb().prepare("SELECT json FROM snapshots WHERE mint LIKE '%:baseline' AND day='t0'").all() as { json: string }[]).map((r) => JSON.parse(r.json) as Report);
const ctrl = new Set<string>(process.argv.slice(2));
const share = (xs: (string | number)[]) => { const m = new Map<string | number, number>(); for (const x of xs) m.set(x, (m.get(x) || 0) + 1); return Math.max(0, ...m.values()) / Math.max(1, xs.length); };
for (const engine of ["v1", "v1.1"] as EngineVersion[]) {
  const b = new Map<string, [number, number]>();
  const add = (k: string, n: number, ok: boolean) => { const x = b.get(k) || [0, 0]; x[0] += ok ? n : 0; x[1] += n; b.set(k, x); };
  let synth = 0;
  const ls: number[] = [];
  for (const r of reps) {
    if (ctrl.has(r.mint)) continue;
    const ex = exposureAsOf(r, T0, engine);
    const ax = holderAxis(r, ex.entities);
    if (ax.synthetic) synth++;
    if (ax.linkedShare !== null) ls.push(ax.linkedShare);
    const by = new Map(r.holders.map((h) => [h.address, h]));
    for (const e of ex.entities.filter((x) => x.members.length >= 2)) {
      const hs = e.members.map((m) => by.get(m)!).filter(Boolean);
      const ts = hs.map((h) => h.funding?.ts).filter((t): t is number => !!t);
      const a = ts.length === hs.length && Math.max(...ts) - Math.min(...ts) <= 600;
      const bb = share(hs.map((h) => h.funding?.lamports ?? -1)) >= 0.8;
      const arr = hs.map((h) => { const t = r.evidence?.transfers.filter((x) => x.holder === h.address && x.direction === "in").map((x) => x.ts).sort()[0]; return t ? Math.floor(t / 600) : -1; });
      const c = share(hs.map((h) => h.amount)) >= 0.8 || share(arr) >= 0.8;
      const ok = Number(a) + Number(bb) + Number(c) >= 2;
      const relayed = hs.some((h) => (h.funding?.hops.length || 0) > 1);
      const type = e.signals.length > 1 ? "multi-signal" : e.signals[0] === "S1" ? (relayed ? "S1 via relays" : "S1 direct") : e.signals[0];
      add(type, hs.length, ok);
      add("ALL", hs.length, ok);
    }
  }
  ls.sort((x, y) => x - y);
  console.log(`== ${engine}: synthetic ${synth}, median linked share ${ls[Math.floor(ls.length / 2)].toFixed(3)}`);
  for (const [k, [ok, n]] of [...b].sort()) console.log("  ", k.padEnd(16), `${ok}/${n}`, (ok / n).toFixed(2));
}
