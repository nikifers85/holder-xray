// Final results of the pre-registered study in plain sentences (Addendum 9-dic (vídeo y hilo) §3).
// Everything is read from computeStudy("v1") (registered engine) and computeExploratory(); nothing here runs a test.
// Rule shown on the page: a hypothesis is "supported" when its registered test has a Holm-adjusted p < 0.05
// (H1: the primary Spearman test, as in PREREG §4; H3: either of its two tests, its own Holm family).
import type { cachedExploratory, cachedStudy } from "./analysis";
import { STUDY_DRY_RUN } from "./analysis";

type Study = ReturnType<typeof cachedStudy>;
type Ex = ReturnType<typeof cachedExploratory>;

export const ALPHA = 0.05;

export interface Verdict {
  id: "H1" | "H2" | "H3";
  claim: string;
  supported: boolean | null; // null = not computable
  pHolm: number | null;
  sentence: string;
}

const fin = (x: number | null | undefined): x is number => typeof x === "number" && Number.isFinite(x);
export const pFmt = (p: number | null | undefined) => (!fin(p) ? "n/a" : p < 0.001 ? "< 0.001" : p.toFixed(3));
/** " = 0.012", " < 0.001" or " = n/a", to follow a "p". */
export const pIs = (p: number | null | undefined) => (fin(p) && p < 0.001 ? " < 0.001" : ` = ${pFmt(p)}`);
const pc = (k: number, n: number) => (n ? `${Math.round((100 * k) / n)}%` : "n/a");
const ret = (x: number | null | undefined) => (!fin(x) ? "n/a" : `${x >= 0 ? "+" : ""}${(x * 100).toFixed(0)}%`);
const word = (v: boolean | null) => (v === null ? "not computable" : v ? "supported" : "not supported");

export function verdicts(s: Study): Verdict[] {
  const t = s.tests;
  const h1p = t.h1Spearman.pHolm;
  const h1: Verdict = {
    id: "H1",
    claim: "more hidden concentration at T0 → lower 7-day return and more deaths",
    supported: fin(h1p) ? h1p < ALPHA : null,
    pHolm: fin(h1p) ? h1p : null,
    sentence: "",
  };
  h1.sentence =
    `H1 ${word(h1.supported)}: Spearman ρ = ${fin(t.h1Spearman.rho) ? t.h1Spearman.rho.toFixed(2) : "n/a"} between hidden concentration and 7-day return ` +
    `(N = ${t.h1Spearman.n}, Holm p${pIs(h1p)}); deaths ${t.h1Fisher.q5.deaths}/${t.h1Fisher.q5.n} in the top quintile vs ${t.h1Fisher.q1.deaths}/${t.h1Fisher.q1.n} in the bottom (Holm p${pIs(t.h1Fisher.pHolm)}).`;

  const h2p = t.h2MannWhitney.pHolm;
  const h2: Verdict = {
    id: "H2",
    claim: "an entity selling ≥ 10% in the first 48 h → lower return from 48 h to 7 days",
    supported: fin(h2p) ? h2p < ALPHA : null,
    pHolm: fin(h2p) ? h2p : null,
    sentence: "",
  };
  h2.sentence =
    h2.supported === null
      ? `H2 not computable${STUDY_DRY_RUN ? " in the dry run (it needs the 48 h → 7 d return)" : ""}.`
      : `H2 ${word(h2.supported)}: median return 48 h → 7 d ${ret(t.h2MannWhitney.medianFlagged)} for the ${t.h2MannWhitney.nA} flagged tokens vs ${ret(t.h2MannWhitney.medianNotFlagged)} for the other ${t.h2MannWhitney.nB} (Holm p${pIs(h2p)}).`;

  const f = s.h3.fisher, m = s.h3.mannWhitney;
  const h3ps = [f.pHolm, m.pHolm].filter(fin);
  const h3: Verdict = {
    id: "H3",
    claim: "a synthetic holder base → more deaths and a lower 7-day return",
    supported: h3ps.length ? h3ps.some((p) => p < ALPHA) : null,
    pHolm: h3ps.length ? Math.min(...h3ps) : null,
    sentence: "",
  };
  h3.sentence =
    `H3 ${word(h3.supported)}: deaths ${f.flagged.deaths}/${f.flagged.n} (${pc(f.flagged.deaths, f.flagged.n)}) with a synthetic holder base vs ${f.notFlagged.deaths}/${f.notFlagged.n} (${pc(f.notFlagged.deaths, f.notFlagged.n)}) without (Holm p${pIs(f.pHolm)}); ` +
    `median 7-day return ${ret(m.medianFlagged)} vs ${ret(m.medianNotFlagged)} (Holm p${pIs(m.pHolm)}).`;
  return [h1, h2, h3];
}

/** Deaths at 7 days by decile of naive top-10 (E1), for the bar chart. */
export function decileDeaths(ex: Ex) {
  return ex.e1.deciles.map((d) => ({ label: d.label, deaths: d.d7.deaths, known: d.d7.known, rate: d.d7.known ? d.d7.deaths / d.d7.known : null }));
}

/** One sentence for /report, the home page and the OG cards. Null until the 7-day outcome exists. */
export function summarySentence(s: Study | null, ex: Ex | null): string | null {
  if (!s || !s.horizons.find((h) => h.h === 7)?.ready) return null;
  const v = verdicts(s);
  const sup = v.filter((x) => x.supported);
  const head = (STUDY_DRY_RUN ? "DRY RUN with 1-day data, not the study result. " : "") + (sup.length
    ? `7-day results: ${sup.map((x) => `${x.id} supported (Holm p${pIs(x.pHolm)})`).join(", ")}; ${v.filter((x) => x.supported === false).map((x) => x.id).join(", ") || "none"} not supported.`
    : `7-day results: none of the pre-registered hypotheses is supported (${v.map((x) => `${x.id} Holm p${pIs(x.pHolm)}`).join(", ")}).`);
  if (!ex?.ready) return head;
  const d = decileDeaths(ex);
  const top = d[d.length - 1], bottom = d[0];
  if (!top?.known || !bottom?.known) return head;
  return `${head} Deaths at 7 days: ${pc(top.deaths, top.known)} in the most concentrated decile vs ${pc(bottom.deaths, bottom.known)} in the least (exploratory).`;
}
