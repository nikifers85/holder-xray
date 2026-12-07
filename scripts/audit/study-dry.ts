import "../env";
import { computeStudy } from "../../src/lib/analysis";
// Runs the study computation on a database copy. No outcomes exist yet (prints exposure-side numbers only).
const s = computeStudy();
console.log(JSON.stringify({ n: s.n, headline: { ...s.headline, medianHidden: s.headline.medianHidden.median }, families: s.families, pads: s.launchpads }, null, 1));
for (const r of s.rows.filter((x) => x.scanned).sort((a, b) => (a.family || "").localeCompare(b.family || "", undefined, { numeric: true })))
  console.log(r.family, r.symbol.padEnd(8), r.mint.slice(0, 6), "cov", r.coverage?.toFixed(2), "E2", r.linkedShare?.toFixed(2), "maxEnt", r.maxEntityWallets, r.synthetic ? "SYNTH" : "", "hidden", r.hidden);
