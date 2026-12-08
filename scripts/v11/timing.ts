import "../env";
import { getDb } from "../../src/lib/db";
import { evaluate, type Report } from "../../src/lib/scan";
const rows = getDb().prepare("SELECT mint, json FROM reports").all() as { mint: string; json: string }[];
console.log("reports", rows.length);
const t: [number, string, number][] = [];
for (const { mint, json } of rows) {
  const r = JSON.parse(json) as Report;
  const a = Date.now(); evaluate(r, { highConfidenceOnly: false, includeNonPersons: false, engine: "v1" }); const b = Date.now();
  evaluate(r, { highConfidenceOnly: false, includeNonPersons: false, engine: "v1.1" }); const c = Date.now();
  t.push([c - b, mint.slice(0, 6) + " " + r.holders.length + "h " + r.groups.length + "g", b - a]);
}
t.sort((x, y) => y[0] - x[0]);
console.log("total v1.1 ms", t.reduce((s, x) => s + x[0], 0), "v1 ms", t.reduce((s, x) => s + x[2], 0), t.slice(0, 5));
