import { cachedExploratory, cachedStudy, dryRunSource } from "@/lib/analysis";
import { STUDY_DRY_RUN } from "@/lib/dryRun";
import { registeredResults, registeredSummary } from "@/lib/verdicts";

export const dynamic = "force-dynamic";

// Study results as JSON (derived numbers only). Updates itself as daily data accumulates.
// `registered`: the five registered tests, each with its Holm-adjusted p (no per-hypothesis verdict, Addendum 10-dic §1.2).
// `exploratory`: E1 deciles and E4 groups (ties never split), labelled exploratory.
export async function GET() {
  const s = cachedStudy();
  const ex = cachedExploratory();
  const ready7 = !!s.horizons.find((h) => h.h === 7)?.ready;
  return Response.json(
    {
      ...s,
      // Dress rehearsal marker (11-dic (b) §A.1): true only on a local rehearsal server, never in production.
      dryRun: STUDY_DRY_RUN,
      dryRunSourceHorizon: dryRunSource(),
      registered: ready7 ? registeredResults(s) : null,
      registeredSummary: registeredSummary(s),
      exploratory: { ready: ex.ready, n: ex.n, e1: ex.e1.deciles, e4: ex.e4.groups, tests: ex.tests },
      attribution: { text: "Data by Coingecko API", url: "https://www.coingecko.com/en/api/" },
    },
    { headers: { "cache-control": "public, max-age=300" } },
  );
}
