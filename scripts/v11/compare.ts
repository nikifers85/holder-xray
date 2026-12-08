import "../env";
import fs from "node:fs";
import { getDb } from "../../src/lib/db";
import { evaluate, type Report } from "../../src/lib/scan";
import { holderAxis } from "../../src/lib/payload";
// v1 vs v1.1 on the T0 baselines (250 cohort + 30 control): synthetic bases, linked share, links per signal.
const cohort = JSON.parse(fs.readFileSync(process.env.COHORT || "data/cohort.json", "utf8"));
const ctrl = new Set<string>((cohort.control || []).map((x: { mint: string } | string) => (typeof x === "string" ? x : x.mint)));
const rows = getDb().prepare("SELECT mint, json FROM snapshots WHERE mint LIKE '%:baseline' AND day='t0'").all() as { mint: string; json: string }[];
const out: Record<string, unknown>[] = [];
const sig: Record<string, Record<string, number>> = { v1: {}, "v1.1": {} };
for (const { json } of rows) {
  const r = JSON.parse(json) as Report;
  const row: Record<string, unknown> = { mint: r.mint, symbol: r.token.symbol, control: ctrl.has(r.mint), launchpad: (r.facts as { launchpad?: string }).launchpad ?? null };
  for (const engine of ["v1", "v1.1"] as const) {
    const ev = evaluate(r, { highConfidenceOnly: false, includeNonPersons: false, engine });
    const ax = holderAxis(r, ev.entities);
    if (!ctrl.has(r.mint)) for (const g of ev.groupsUsed) if (!g.id.startsWith("X-")) {
      const k = `${g.signal}${g.confidence === "weak" ? "-weak" : ""}`;
      sig[engine][k + " groups"] = (sig[engine][k + " groups"] || 0) + 1;
      sig[engine][k + " wallets"] = (sig[engine][k + " wallets"] || 0) + g.members.length;
    }
    row[engine] = { synthetic: ax.synthetic, linkedShare: ax.linkedShare, top: ev.entities[0] ? { pct: ev.entities[0].pct, n: ev.entities[0].members.length, signals: ev.entities[0].signals } : null, coverage: ax.coverage };
  }
  out.push(row);
}
fs.writeFileSync(process.argv[2], JSON.stringify(out));
const coh = out.filter((x) => !x.control);
for (const e of ["v1", "v1.1"]) {
  const s = coh.filter((x) => (x[e] as { synthetic: boolean }).synthetic).length;
  const ls = coh.map((x) => (x[e] as { linkedShare: number | null }).linkedShare).filter((x): x is number => x !== null).sort((a, b) => a - b);
  console.log(e, "synthetic", s, "/", coh.length, "median linked share", ls[Math.floor(ls.length / 2)], "links (edges) per signal", sig[e]);
}
