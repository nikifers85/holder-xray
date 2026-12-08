import "../env";
import { getDb, kvGet } from "../../src/lib/db";
import { footprint } from "../../src/lib/analysis";
import type { Report } from "../../src/lib/scan";
// Which footprint addresses connect the most tokens (exposure data only).
const T0 = Date.parse("2026-12-07T10:53:55.877Z");
const reps = (getDb().prepare("SELECT json FROM snapshots WHERE mint LIKE '%:baseline' AND day='t0'").all() as { json: string }[]).map((r) => JSON.parse(r.json) as Report);
const where = new Map<string, Set<string>>();
for (const r of reps) for (const a of footprint(r, T0)) where.set(a, (where.get(a) || new Set()).add(r.mint));
const top = [...where].filter(([, s]) => s.size >= 3).sort((a, b) => b[1].size - a[1].size).slice(0, 15);
for (const [a, s] of top) console.log(a, s.size, JSON.stringify(kvGet("address_kind", a)), JSON.stringify(kvGet("wallet_funding", a))?.slice(0, 120));
