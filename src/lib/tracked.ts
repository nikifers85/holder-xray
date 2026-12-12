import { utcDay } from "./db";
import { listReports, studyListing, type ListedReport } from "./listing";
import { loadCohortFile } from "./study";
import { entitiesOnTheMove } from "./since";
import { baselineReport, tokenRows } from "./analysis";
import { bestLiveExample, stillLiveHistory } from "./deep";

/** The live example on the home page's first screen ($UBF, a real cohort token). */
export const HOME_EXAMPLE = "sinp3FLUBfTbB95YbpErcaWMhseckaaP9Z2LYjxpump";

export type HomeTab = "independent" | "hidden";
/** The home page's cohort ranking for one tab (study cohort only, baseline scans, engine v1.2 entities), as rendered. */
export function homeRanking(rows: ListedReport[], tab: HomeTab): ListedReport[] {
  const ranked = rows.filter((r) => r.inCohort && r.strongEntities > 0);
  return tab === "hidden"
    ? ranked.filter((r) => r.hidden > 0).sort((a, b) => b.hidden - a.hidden).slice(0, 12)
    : [...ranked].sort((a, b) => b.strongLinkedShare - a.strongLinkedShare || b.hidden - a.hidden).slice(0, 12);
}

/** Every token the home page links to: the example, the Still-live row and its history, both rankings, entities on the move. */
export function homeMints(): string[] {
  const rows = studyListing().rows;
  const out = new Set<string>([HOME_EXAMPLE]);
  const live = bestLiveExample();
  if (live) out.add(live);
  for (const s of stillLiveHistory()) out.add(s.mint);
  for (const tab of ["independent", "hidden"] as const) for (const r of homeRanking(rows, tab)) out.add(r.mint);
  const cohort = loadCohortFile();
  if (cohort) for (const m of entitiesOnTheMove(cohort.cohort.map((c) => c.mint), baselineReport).slice(0, 6)) out.add(m.mint);
  return [...out];
}

const G = globalThis as unknown as { __hxTracked?: { day: string; set: Set<string> } };
/**
 * After the final (7-day) outcome (Addendum 11-dic (e) §4), the daily on-chain balance read covers only the tokens with
 * a synthetic holder base (engine v1 or v1.2, as in the study) and the tokens the home page shows. Computed once a day.
 */
export function trackedAfterFinal(): Set<string> {
  const day = utcDay();
  if (G.__hxTracked?.day === day) return G.__hxTracked.set;
  const set = new Set<string>(homeMints());
  for (const engine of ["v1", "v1.2"] as const) for (const r of tokenRows(engine)) if (r.synthetic) set.add(r.mint);
  G.__hxTracked = { day, set };
  return set;
}

/**
 * Three tokens already scanned, linked from the "Funding trace paused" notice (11-dic (e) §5): $UBF, the token on the
 * Still-live row and another cohort token from the home ranking. Never the token being viewed; always three when the
 * data has them.
 */
export function scannedExamples(current: string): { mint: string; symbol: string }[] {
  const rows = studyListing().rows;
  const sym = new Map(listReports().map((r) => [r.mint, r.symbol] as const));
  const picks: string[] = [];
  const add = (m: string | null | undefined) => { if (m && m !== current && sym.has(m) && !picks.includes(m)) picks.push(m); };
  add(HOME_EXAMPLE);
  add(bestLiveExample());
  for (const r of [...homeRanking(rows, "independent"), ...rows.filter((x) => x.inCohort)]) {
    if (picks.length >= 3) break;
    add(r.mint);
  }
  return picks.slice(0, 3).map((mint) => ({ mint, symbol: sym.get(mint)! }));
}
