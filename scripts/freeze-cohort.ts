import "./env";
import { freezeCohort } from "../src/lib/study";
// Freezes the study cohort (normally done in production by the job runner with FREEZE_COHORT=1).
freezeCohort().then((f) => {
  const pads: Record<string, number> = {};
  for (const e of f.cohort) pads[e.launchpad] = (pads[e.launchpad] || 0) + 1;
  console.log(JSON.stringify({ t0: f.t0, universe: f.universe, cohort: f.cohort.length, control: f.control.length, pads, controlSyms: f.control.map((c) => c.symbol).join(","), nullT0: [...f.cohort, ...f.control].filter((e) => e.t0.priceUsd === null).length }, null, 1));
  process.exit(0);
}).catch((e) => { console.error(e); process.exit(1); });
