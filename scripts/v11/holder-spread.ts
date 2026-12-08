import "../env";
import fs from "node:fs";
import { getDb, kvGet } from "../../src/lib/db";
import type { Report } from "../../src/lib/scan";
// How many scanned tokens' top 40 each person wallet appears in, with its activity profile.
const seen = new Map<string, Report>();
for (const sql of ["SELECT json FROM snapshots WHERE mint LIKE '%:baseline' AND day='t0'", "SELECT json FROM reports"])
  for (const { json } of getDb().prepare(sql).all() as { json: string }[]) { const r = JSON.parse(json) as Report; if (!seen.has(r.mint)) seen.set(r.mint, r); }
const n = new Map<string, Set<string>>();
for (const r of seen.values()) for (const h of r.holders) if (h.kind === "person") n.set(h.address, (n.get(h.address) || new Set()).add(r.mint));
const hist = new Map<number, number>();
for (const s of n.values()) hist.set(s.size, (hist.get(s.size) || 0) + 1);
console.log([...hist].sort((a, b) => a[0] - b[0]).map(([k, v]) => `${k}:${v}`).join(" "));
const multi = [...n].filter(([, s]) => s.size >= 3).map(([a, s]) => ({ address: a, tokens: s.size, profile: kvGet("address_kind", a), funding: kvGet("wallet_funding", a) }));
fs.writeFileSync(process.argv[2], JSON.stringify(multi));
for (const m of multi.sort((a, b) => b.tokens - a.tokens).slice(0, 14)) console.log(m.address.slice(0, 8), m.tokens, JSON.stringify(m.profile)?.slice(0, 70));
