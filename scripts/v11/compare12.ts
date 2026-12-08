import "../env";
import { getDb } from "../../src/lib/db";
import { exposureAsOf } from "../../src/lib/analysis";
import { holderAxis } from "../../src/lib/payload";
import type { EngineVersion, Report } from "../../src/lib/scan";
// Exposure at T0 per engine: synthetic bases, multi-wallet entities, linked wallets, median linked share.
const T0 = Date.parse("2026-12-07T10:53:55.877Z");
const ctrl = new Set(process.argv.slice(2));
const reps = (getDb().prepare("SELECT json FROM snapshots WHERE mint LIKE '%:baseline' AND day='t0'").all() as { json: string }[]).map((r) => JSON.parse(r.json) as Report);
const syn: Record<string, Set<string>> = {};
for (const engine of ["v1", "v1.1", "v1.2"] as EngineVersion[]) {
  for (const grp of ["cohort", "control"]) {
    let s = 0, ents = 0, linked = 0; const ls: number[] = []; const names: string[] = [];
    for (const r of reps) {
      if (ctrl.has(r.mint) !== (grp === "control")) continue;
      const ex = exposureAsOf(r, T0, engine);
      const ax = holderAxis(r, ex.entities);
      const multi = ex.entities.filter((e) => e.members.length >= 2);
      ents += multi.length; linked += ax.linkedWallets; ls.push(ax.linkedShare);
      if (ax.synthetic) { s++; names.push(`${r.token.symbol}:${r.mint.slice(0, 6)}`); }
    }
    ls.sort((a, b) => a - b);
    if (grp === "cohort") syn[engine] = new Set(names);
    console.log(engine, grp, { synthetic: s, entities: ents, linkedWallets: linked, medianLinkedShare: +ls[Math.floor(ls.length / 2)].toFixed(3), ...(grp === "control" ? { names } : {}) });
  }
}
console.log("v1.1 not v1.2:", [...syn["v1.1"]].filter((x) => !syn["v1.2"].has(x)), "v1.2 not v1.1:", [...syn["v1.2"]].filter((x) => !syn["v1.1"].has(x)));
