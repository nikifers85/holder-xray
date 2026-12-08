import "../env";
import { getDb } from "../../src/lib/db";
import type { Report } from "../../src/lib/scan";
const reps = (getDb().prepare("SELECT json FROM snapshots WHERE mint LIKE '%:baseline' AND day='t0'").all() as { json: string }[]).map((r) => JSON.parse(r.json) as Report);
for (const a of process.argv.slice(2)) {
  let asHolder = 0, asOther = 0;
  for (const r of reps) { if (r.holders.some((h) => h.kind === "person" && h.address === a)) asHolder++; else if (r.holders.some((h) => h.funding && (h.funding.hops.includes(a) || h.funding.root === a))) asOther++; }
  console.log(a.slice(0, 6), { asHolder, asFunderOrRoot: asOther });
}
