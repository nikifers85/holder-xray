import "../env";
import { getDb } from "../../src/lib/db";
import { evidenceFromCache } from "../../src/lib/evidence";
import type { Report } from "../../src/lib/scan";
// Dry run of the evidence backfill on a copy of the production database (prints, writes nothing).
const rows = getDb().prepare("SELECT json FROM snapshots WHERE mint LIKE '%:baseline'").all() as { json: string }[];
for (const r of rows) {
  const rep = JSON.parse(r.json) as Report;
  console.log(rep.token.symbol.padEnd(8), rep.mint.slice(0, 6), evidenceFromCache(rep).check);
}
