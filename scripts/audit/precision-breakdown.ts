import "../env";
import { getDb, kvGet } from "../../src/lib/db";
import { exposureAsOf } from "../../src/lib/analysis";
import type { Report } from "../../src/lib/scan";
// Breaks the corroboration check (precision.ts) down by the root's profile and entity size.
const T0 = Date.parse("2026-12-07T10:53:55.877Z");
const reps = (getDb().prepare("SELECT json FROM snapshots WHERE mint LIKE '%:baseline' AND day='t0'").all() as { json: string }[]).map((r) => JSON.parse(r.json) as Report);
const share = (xs: (string | number)[]) => { const m = new Map<string | number, number>(); for (const x of xs) m.set(x, (m.get(x) || 0) + 1); return Math.max(0, ...m.values()) / Math.max(1, xs.length); };
const rootTokens = new Map<string, Set<string>>();
for (const r of reps) for (const h of r.holders) if (h.kind === "person" && h.funding?.rootKind === "wallet") rootTokens.set(h.funding.root, (rootTokens.get(h.funding.root) || new Set()).add(r.mint));
const buckets = new Map<string, { ent: number; ok: number; w: number; wok: number }>();
const add = (k: string, n: number, ok: boolean) => { const b = buckets.get(k) || { ent: 0, ok: 0, w: 0, wok: 0 }; b.ent++; b.w += n; if (ok) { b.ok++; b.wok += n; } buckets.set(k, b); };
const examples: string[] = [];
for (const r of reps) {
  const ex = exposureAsOf(r, T0);
  const by = new Map(r.holders.map((h) => [h.address, h]));
  for (const e of ex.entities.filter((x) => x.members.length >= 2)) {
    const hs = e.members.map((m) => by.get(m)!).filter(Boolean);
    const ts = hs.map((h) => h.funding?.ts).filter((t): t is number => !!t);
    const a = ts.length === hs.length && Math.max(...ts) - Math.min(...ts) <= 600;
    const b = share(hs.map((h) => h.funding?.lamports ?? -1)) >= 0.8;
    const arr = hs.map((h) => { const t = r.evidence?.transfers.filter((x) => x.holder === h.address && x.direction === "in").map((x) => x.ts).sort()[0]; return t ? Math.floor(t / 600) : -1; });
    const c = share(hs.map((h) => h.amount)) >= 0.8 || share(arr) >= 0.8;
    const ok = Number(a) + Number(b) + Number(c) >= 2;
    const roots = [...new Set(hs.map((h) => h.funding?.root).filter(Boolean))] as string[];
    const p = roots[0] ? kvGet<{ kind: string; sigs: number; spanDays: number | null }>("address_kind", roots[0]) : null;
    const relayed = hs.some((h) => (h.funding?.hops.length || 0) > 1);
    const busy = p && p.sigs >= 1000 ? (p.spanDays !== null && p.spanDays < 3 ? "hub<3d" : "busy>=1000sigs") : p ? "quiet<1000sigs" : "unprofiled";
    const sig = e.signals.join("+");
    const size = hs.length >= 20 ? "20+" : hs.length >= 5 ? "5-19" : "2-4";
    add(`signals ${sig}`, hs.length, ok);
    add(`root ${busy}${relayed ? " via relay" : " direct"}`, hs.length, ok);
    add(`size ${size}`, hs.length, ok);
    add(`root in ${Math.min(5, rootTokens.get(roots[0] || "")?.size || 0)}+ tokens`, hs.length, ok);
    if (!ok && examples.length < 12 && hs.length >= 3) {
      const span = ts.length ? ((Math.max(...ts) - Math.min(...ts)) / 86400).toFixed(1) : "?";
      examples.push(`${r.token.symbol} ${r.mint.slice(0, 5)} ${e.id} ${hs.length}w ${sig} root ${roots[0]?.slice(0, 6)} ${busy} span ${span}d tokensOfRoot ${rootTokens.get(roots[0] || "")?.size}`);
    }
  }
}
for (const [k, b] of [...buckets].sort()) console.log(k.padEnd(34), `entities ${b.ok}/${b.ent}`, `wallets ${b.wok}/${b.w}`, (b.wok / b.w).toFixed(2));
console.log(examples.join("\n"));
