import "../env";
import { getDb } from "../../src/lib/db";
import { evaluate, type Report } from "../../src/lib/scan";
import { firstActivity, isService, registry } from "../../src/lib/engine/v11";
// Explain v1 vs v1.1 for one baseline: S1 groups, roots, registry hits, new-wallet flags.
const prefix = process.argv[2];
const row = getDb().prepare("SELECT json FROM snapshots WHERE mint LIKE ? AND day='t0'").get(`${prefix}%:baseline`) as { json: string };
const r = JSON.parse(row.json) as Report;
for (const engine of ["v1", "v1.1"] as const) {
  const ev = evaluate(r, { highConfidenceOnly: false, includeNonPersons: false, engine });
  console.log(`== ${engine}: ${r.token.symbol} entities`, ev.entities.slice(0, 3).map((e) => `${e.members.length}w ${e.pct.toFixed(1)}% ${e.signals}`).join(" | "));
  for (const g of ev.groupsUsed.filter((g) => g.signal === "S1")) console.log(" ", g.id, g.confidence, g.members.length, "via", g.via?.slice(0, 8), isService(g.via || "") ? `SERVICE(${registry().services.get(g.via!)!.label})` : "", engine === "v1.1" ? `new=${g.members.map((m) => firstActivity(m)).map((x) => (x === null ? "?" : x ? "Y" : "n")).join("")}` : "");
}
const hops = new Map<string, number>();
for (const h of r.holders) if (h.funding) for (const a of h.funding.hops) if (isService(a)) hops.set(a, (hops.get(a) || 0) + 1);
console.log("registry hops:", [...hops].map(([a, n]) => `${a.slice(0, 8)}x${n} ${registry().services.get(a)!.label}`).join(", "));
