import "../env";
import { getDb } from "../../src/lib/db";
import { exposureAsOf } from "../../src/lib/analysis";
import type { Report } from "../../src/lib/scan";
// Estimated precision of v1 links: share of linked wallets whose entity is corroborated by >= 2 of 3
// features the engine does NOT use: (a) all member fundings within 10 minutes, (b) >= 80 % of members
// funded with the same lamports, (c) >= 80 % of members hold the same token balance or received the
// token in the same 10-minute window.
const T0 = Date.parse("2026-12-07T10:53:55.877Z");
const reps = (getDb().prepare("SELECT json FROM snapshots WHERE mint LIKE '%:baseline' AND day='t0'").all() as { json: string }[]).map((r) => JSON.parse(r.json) as Report);
let linked = 0, corroborated = 0, entities = 0, entOk = 0;
const weak: string[] = [];
const share = (xs: (string | number)[]) => { const m = new Map<string | number, number>(); for (const x of xs) m.set(x, (m.get(x) || 0) + 1); return Math.max(0, ...m.values()) / Math.max(1, xs.length); };
for (const r of reps) {
  const ex = exposureAsOf(r, T0);
  const by = new Map(r.holders.map((h) => [h.address, h]));
  for (const e of ex.entities.filter((x) => x.members.length >= 2)) {
    const hs = e.members.map((m) => by.get(m)!).filter(Boolean);
    const ts = hs.map((h) => h.funding?.ts).filter((t): t is number => !!t);
    const a = ts.length === hs.length && Math.max(...ts) - Math.min(...ts) <= 600;
    const b = share(hs.map((h) => h.funding?.lamports ?? -1)) >= 0.8;
    const arrival = hs.map((h) => { const t = r.evidence!.transfers.filter((x) => x.holder === h.address && x.direction === "in").map((x) => x.ts).sort()[0]; return t ? Math.floor(t / 600) : -1; });
    const c = share(hs.map((h) => h.amount)) >= 0.8 || share(arrival) >= 0.8;
    const k = Number(a) + Number(b) + Number(c);
    entities++; linked += hs.length;
    if (k >= 2) { corroborated += hs.length; entOk++; } else weak.push(`${r.token.symbol} ${r.mint.slice(0, 6)} ${hs.length}w a=${a} b=${b} c=${c}`);
  }
}
console.log({ entities, entitiesCorroborated: entOk, linkedWallets: linked, corroboratedWallets: corroborated, precisionEstimate: (corroborated / linked).toFixed(3) });
console.log(weak.join("\n"));
