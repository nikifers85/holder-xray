import "../env";
import { backfillEvidence, computeStudy } from "../../src/lib/analysis";
// Applies the evidence backfill to the database in DATA_DIR (a copy) and recomputes the study.
console.log("backfilled", backfillEvidence(), "again", backfillEvidence());
const s = computeStudy();
console.log(s.n, s.families.count, s.families.sizes.join(","), s.headline.synthetic, s.headline.meanCoverage);
