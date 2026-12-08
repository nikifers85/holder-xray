import "../env";
import { getDb } from "../../src/lib/db";
import type { Report } from "../../src/lib/scan";
const m = new Map<string, { label: string; kinds: Set<string>; tokens: number }>();
for (const sql of ["SELECT json FROM snapshots WHERE mint LIKE '%:baseline' AND day='t0'", "SELECT json FROM reports"])
  for (const { json } of getDb().prepare(sql).all() as { json: string }[]) for (const h of (JSON.parse(json) as Report).holders) if (h.label) { const x = m.get(h.address) || { label: h.label, kinds: new Set(), tokens: 0 }; x.kinds.add(h.kind); x.tokens++; m.set(h.address, x); }
for (const [a, x] of [...m].sort((p, q) => q[1].tokens - p[1].tokens)) console.log(a.slice(0, 8), x.tokens, JSON.stringify(x.label), [...x.kinds].join(","));
