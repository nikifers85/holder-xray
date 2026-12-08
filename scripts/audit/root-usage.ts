import "../env";
import { getDb, kvGet } from "../../src/lib/db";
import { evaluate, type Report } from "../../src/lib/scan";
import { loadCohortFile } from "../../src/lib/study";
// Where an address acts as root funder of multi-wallet entities (stored reports and pinned baselines).
const addr = process.argv[2];
const cohort = new Map((loadCohortFile()?.cohort || []).concat(loadCohortFile()?.control || []).map((e) => [e.mint, e.group]));
const seen = new Set<string>();
for (const sql of ["SELECT json FROM snapshots WHERE mint LIKE '%:baseline' AND day='t0'", "SELECT json FROM reports"]) {
  for (const { json } of getDb().prepare(sql).all() as { json: string }[]) {
    const r = JSON.parse(json) as Report;
    if (seen.has(r.mint)) continue;
    const ev = evaluate(r, { highConfidenceOnly: false, includeNonPersons: false });
    const by = new Map(r.holders.map((h) => [h.address, h]));
    for (const e of ev.entities.filter((x) => x.members.length >= 2)) {
      const n = e.members.filter((m) => by.get(m)?.funding?.root === addr).length;
      if (n >= 2) { seen.add(r.mint); console.log(r.token.symbol, r.mint.slice(0, 6), cohort.get(r.mint) || "user scan", e.id, `${n}/${e.members.length} wallets`, e.signals.join("+"), `hops ${[...new Set(e.members.map((m) => by.get(m)?.funding?.hops.length))].join(",")}`); }
    }
  }
}
console.log("profile", JSON.stringify(kvGet("address_kind", addr)));
