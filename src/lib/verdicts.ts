// Final results of the pre-registered study, test by test (Addendum 10-dic §1.2).
// PREREG.md registers five tests and their Holm families, but no rule that turns them into one verdict per
// hypothesis, so none is given: each test is reported with its Holm-adjusted p, and the summary counts how many
// are significant. Everything is read from computeStudy("v1") (registered engine) and computeExploratory().
import type { cachedExploratory, cachedStudy } from "./analysis";
import { dryRunSource } from "./analysis";

type Study = ReturnType<typeof cachedStudy>;
type Ex = ReturnType<typeof cachedExploratory>;

export const ALPHA = 0.05;

export interface TestResult {
  id: "H1a" | "H1b" | "H2" | "H3a" | "H3b";
  label: string;
  p: number | null;
  pHolm: number | null;
  significant: boolean | null; // null = not computable
  detail: string;
}

const fin = (x: number | null | undefined): x is number => typeof x === "number" && Number.isFinite(x);
export const pFmt = (p: number | null | undefined) => (!fin(p) ? "n/a" : p < 0.001 ? "< 0.001" : p.toFixed(3));
/** " = 0.012", " < 0.001" or " = n/a", to follow a "p". */
export const pIs = (p: number | null | undefined) => (fin(p) && p < 0.001 ? " < 0.001" : ` = ${pFmt(p)}`);
const pc = (k: number, n: number) => (n ? `${Math.round((100 * k) / n)}%` : "n/a");
const ret = (x: number | null | undefined) => (!fin(x) ? "n/a" : `${x >= 0 ? "+" : ""}${(x * 100).toFixed(0)}%`);

/** The five registered tests (PREREG §4 and the 7 Dec H3 amendment), in registration order. */
export function registeredResults(s: Study): TestResult[] {
  const t = s.tests, f = s.h3.fisher, m = s.h3.mannWhitney;
  const mk = (id: TestResult["id"], label: string, p: number, pHolm: number, detail: string): TestResult => ({
    id, label, p: fin(p) ? p : null, pHolm: fin(pHolm) ? pHolm : null, significant: fin(pHolm) ? pHolm < ALPHA : null, detail,
  });
  return [
    mk("H1a", "Spearman: more hidden concentration, lower 7-day return", t.h1Spearman.p, t.h1Spearman.pHolm,
      `ρ = ${fin(t.h1Spearman.rho) ? t.h1Spearman.rho.toFixed(2) : "n/a"}, N = ${t.h1Spearman.n}`),
    mk("H1b", "Fisher: more deaths in the top quintile of hidden concentration than in the bottom", t.h1Fisher.p, t.h1Fisher.pHolm,
      `deaths ${t.h1Fisher.q5.deaths}/${t.h1Fisher.q5.n} vs ${t.h1Fisher.q1.deaths}/${t.h1Fisher.q1.n} (registered rank quintiles)`),
    mk("H2", "Mann–Whitney: entity balance −10% by 48 h, lower return 48 h → 7 d", t.h2MannWhitney.p, t.h2MannWhitney.pHolm,
      `medians ${ret(t.h2MannWhitney.medianFlagged)} (${t.h2MannWhitney.nA} flagged) vs ${ret(t.h2MannWhitney.medianNotFlagged)} (${t.h2MannWhitney.nB})`),
    mk("H3a", "Fisher: more deaths with a synthetic holder base", f.p, f.pHolm,
      `deaths ${f.flagged.deaths}/${f.flagged.n} (${pc(f.flagged.deaths, f.flagged.n)}) vs ${f.notFlagged.deaths}/${f.notFlagged.n} (${pc(f.notFlagged.deaths, f.notFlagged.n)})`),
    mk("H3b", "Mann–Whitney: lower 7-day return with a synthetic holder base", m.p, m.pHolm,
      `medians ${ret(m.medianFlagged)} vs ${ret(m.medianNotFlagged)}`),
  ];
}

/** Deaths at 7 days by decile of naive top-10 (E1, ties never split), for the bar chart. */
export function decileDeaths(ex: Ex) {
  return ex.e1.deciles.map((d) => ({ label: d.label, n: d.n, deaths: d.d7.deaths, known: d.d7.known, rate: d.d7.known ? d.d7.deaths / d.d7.known : null }));
}

/** "k of 5 registered tests significant after Holm: …". Null until the 7-day outcome exists. */
export function registeredSummary(s: Study | null): string | null {
  if (!s || !s.horizons.find((h) => h.h === 7)?.ready) return null;
  const r = registeredResults(s);
  const known = r.filter((x) => x.significant !== null);
  const sig = r.filter((x) => x.significant);
  const list = sig.length ? `: ${sig.map((x) => `${x.id} (Holm p${pIs(x.pHolm)})`).join(", ")}` : "";
  const nc = r.length - known.length;
  return `${sig.length} of ${r.length} registered tests significant after Holm correction${list}${nc ? ` (${nc} not computable)` : ""}.`;
}

/** One sentence for /report, the home page and the OG cards. Null until the 7-day outcome exists. */
export function summarySentence(s: Study | null, ex: Ex | null): string | null {
  const head = registeredSummary(s);
  if (!head) return null;
  const dry = dryRunSource();
  const pre = dry !== null ? `DRY RUN with ${dry}-day data, not the study result. ` : "";
  const base = `${pre}7-day results: ${head}`;
  if (!ex?.ready) return base;
  const d = decileDeaths(ex);
  const top = d[d.length - 1], bottom = d[0];
  if (!top?.known || !bottom?.known) return base;
  return `${base} Exploratory: deaths at 7 days ${pc(top.deaths, top.known)} in the most concentrated decile of naive top-10 vs ${pc(bottom.deaths, bottom.known)} in the least.`;
}

/**
 * Preliminary line for the home page and the OG cards (Addendum 11-dic §2.2): the latest ready horizon before
 * 7 days, registered engine v1, synthetic holder base vs the rest. Null once the 7-day outcome exists (the final
 * summary replaces it) or before any horizon is ready.
 */
export function preliminarySentence(s: Study | null): { h: number; text: string } | null {
  if (!s || s.horizons.find((h) => h.h === 7)?.ready) return null;
  const hz = [...s.horizons].reverse().find((h) => h.ready && h.h < 7);
  if (!hz) return null;
  const f = hz.synthetic.find((g) => g.synthetic), r = hz.synthetic.find((g) => !g.synthetic);
  if (!f?.deathN || !r?.deathN) return null;
  return {
    h: hz.h,
    text:
      `Of the ${f.n} tokens flagged on 7 Dec (registered engine), ${f.deaths} were dead after ${hz.h} day${hz.h > 1 ? "s" : ""} (${pc(f.deaths, f.deathN)}), ` +
      `against ${r.deaths} of ${r.deathN} of the rest (${pc(r.deaths, r.deathN)}). Registered tests at 7 days.`,
  };
}
