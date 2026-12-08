import "../env";
import fs from "node:fs";
import { getDb, kvGet } from "../../src/lib/db";
import { EXCHANGES } from "../../src/lib/services";
import type { Report } from "../../src/lib/scan";
// Registry candidates (engine v1.1): every funder, relay, root and root's funder seen in the stored
// reports (pinned baselines + user scans), with the tokens and wallets it touches. Funding data only.
const seen = new Map<string, Report>();
for (const sql of ["SELECT json FROM snapshots WHERE mint LIKE '%:baseline' AND day='t0'", "SELECT json FROM reports"])
  for (const { json } of getDb().prepare(sql).all() as { json: string }[]) { const r = JSON.parse(json) as Report; if (!seen.has(r.mint)) seen.set(r.mint, r); }
type C = { tokens: Set<string>; wallets: Set<string>; roles: Set<string>; direct: number; viaRelay: number };
const c = new Map<string, C>();
const get = (a: string) => c.get(a) || (c.set(a, { tokens: new Set(), wallets: new Set(), roles: new Set(), direct: 0, viaRelay: 0 }), c.get(a)!);
const labels = new Map<string, string>();
for (const r of seen.values()) for (const h of r.holders) {
  if (h.label) labels.set(h.address, h.label);
  const f = h.funding;
  if (!f || h.kind !== "person") continue;
  f.hops.forEach((a, i) => { const x = get(a); x.tokens.add(r.mint); x.wallets.add(h.address); x.roles.add(i === 0 ? "funder" : "relay-or-root"); if (i === 0) { if (f.hops.length === 1) x.direct++; else x.viaRelay++; } });
  const x = get(f.root); x.tokens.add(r.mint); x.wallets.add(h.address); x.roles.add("root");
  const up = kvGet<{ status: string; funder: string }>("wallet_funding", f.root);
  if (up?.status === "found") { const y = get(up.funder); y.tokens.add(r.mint); y.roles.add("root-funder"); }
}
const out = [...c].filter(([, v]) => v.tokens.size >= 3 || v.wallets.size >= 20).map(([a, v]) => ({
  address: a, tokens: v.tokens.size, wallets: v.wallets.size, roles: [...v.roles], directFundings: v.direct, viaRelayFundings: v.viaRelay,
  exchange: EXCHANGES[a] || null, cgLabel: labels.get(a) || null, profile: kvGet("address_kind", a),
}));
fs.writeFileSync(process.argv[2], JSON.stringify(out, null, 1));
console.log("reports", seen.size, "candidates", out.length, "with profile", out.filter((x) => x.profile).length, "exchange", out.filter((x) => x.exchange).length, "cgLabel", out.filter((x) => x.cgLabel).length);
