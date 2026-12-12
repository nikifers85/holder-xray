// Final results of the pre-registered study, test by test (Addendum 10-dic §1.2).
// PREREG.md registers five tests and their Holm families, but no rule that turns them into one verdict per
// hypothesis, so none is given: each test is reported with its Holm-adjusted p, and the summary counts how many
// are significant. Everything is read from computeStudy("v1") (registered engine) and computeExploratory().
import type { cachedExploratory, cachedStudy } from "./analysis";
import { dryRunSource } from "./analysis";
import { DRY_RUN_MARK } from "./dryRun";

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

/**
 * The 14 Dec headline for /report, the home page and the OG cards (Addendum 11-dic (b) §C.4): the registered H3
 * Fisher test (H3a) in words, then how many of the five registered tests are significant. Null until 7 days.
 */
export function summarySentence(s: Study | null, _ex?: Ex | null): string | null {
  void _ex;
  if (!s || !s.horizons.find((h) => h.h === 7)?.ready) return null;
  const r = registeredResults(s);
  const f = s.h3.fisher, h3a = r.find((x) => x.id === "H3a")!;
  const K = r.filter((x) => x.significant).length;
  const dry = dryRunSource();
  const pre = dry !== null ? `${DRY_RUN_MARK} (${dry}-day outcomes in the 7-day slot). ` : "";
  const counts = `${f.flagged.deaths} of the ${f.flagged.n} flagged tokens were dead (${pc(f.flagged.deaths, f.flagged.n)}), against ${f.notFlagged.deaths} of ${f.notFlagged.n} of the rest (${pc(f.notFlagged.deaths, f.notFlagged.n)})`;
  const test = h3a.significant ? `Fisher exact, Holm p${pIs(h3a.pHolm)}.` : `Not significant after Holm (p${pIs(h3a.pHolm)}).`;
  return `${pre}Registered result, 7 days: ${counts}. ${test} ${K} of ${r.length} registered tests significant.`;
}

type Split = { synthetic: boolean; n: number; deaths: number; deathN: number };
const splitOf = (st: Study, h: number) => {
  const hz = st.horizons.find((x) => x.h === h);
  const f = hz?.synthetic.find((g: Split) => g.synthetic), r = hz?.synthetic.find((g: Split) => !g.synthetic);
  return f?.deathN && r?.deathN ? { f, r } : null;
};
/**
 * Preliminary line for the home page and the OG cards (Addendum 11-dic §2.2, wording of 11-dic (b) §C.1): the latest
 * ready horizon before 7 days, registered engine v1 and product engine v1.2. `before` + "dead" + `after` (the home
 * page links "dead" to its definition on /report). Null once the 7-day outcome exists, or before any horizon.
 */
export function preliminarySentence(s: Study | null, s12: Study | null = null): { h: number; before: string; after: string; text: string } | null {
  if (!s || s.horizons.find((h) => h.h === 7)?.ready) return null;
  const hz = [...s.horizons].reverse().find((h) => h.ready && h.h < 7);
  if (!hz) return null;
  const a = splitOf(s, hz.h);
  if (!a) return null;
  const b = s12 ? splitOf(s12, hz.h) : null;
  const before = `Of the ${a.f.n} tokens the registered engine (v1) flagged on 7 Dec, ${a.f.deaths} were `;
  const after =
    ` after ${hz.h} day${hz.h > 1 ? "s" : ""} (${pc(a.f.deaths, a.f.deathN)}), against ${a.r.deaths} of ${a.r.deathN} of the rest (${pc(a.r.deaths, a.r.deathN)}).` +
    (b ? ` Product engine (v1.2): ${b.f.deaths} of ${b.f.deathN} (${pc(b.f.deaths, b.f.deathN)}), against ${b.r.deaths} of ${b.r.deathN} (${pc(b.r.deaths, b.r.deathN)}).` : "") +
    " Registered tests at 7 days.";
  return { h: hz.h, before, after, text: `${before}dead${after}` };
}

/** A median return as a percentage, U+2212 minus; one decimal when rounding would show a full ±100%. */
export function retPct(x: number): string {
  const v = 100 * x;
  const r = Math.round(v);
  const t = Math.abs(r) >= 100 && Math.abs(v) < 100 ? v.toFixed(1) : String(r);
  return `${t.replace("-", "\u2212")}%`;
}
/**
 * Median return since T0 of the two H3 groups (registered engine v1: synthetic holder base vs the rest) at horizon h,
 * from study.horizons (the same numbers /api/study/results gives). Descriptive (Addendum 12-dic (c) §2).
 */
export function medianReturns(s: Study | null, h: number) {
  const hz = s?.horizons.find((x) => x.h === h);
  if (!hz?.ready) return null;
  const f = hz.synthetic.find((g) => g.synthetic)?.medianReturn, r = hz.synthetic.find((g) => !g.synthetic)?.medianReturn;
  return f && r && f.median !== null && r.median !== null ? { h, f, r, text: `Median return since T0: ${retPct(f.median)} against ${retPct(r.median)}.` } : null;
}

/**
 * The home share card's figures (Addendum 11-dic (c) §2): share dead among the registered engine's flagged tokens
 * and among the rest at the latest ready horizon (7 days once it exists), plus one small line: preliminary until
 * the 7-day outcome, then the registered H3 Fisher test after Holm and how many of the five tests are significant.
 */
export function homeCardFigures(s: Study | null): { h: number; A: number; B: number; N: number; total: number; small: string; final: boolean } | null {
  if (!s) return null;
  const hz = [...s.horizons].reverse().find((h) => h.ready);
  if (!hz) return null;
  const a = splitOf(s, hz.h);
  if (!a) return null;
  const final = hz.h === 7;
  const pct = (k: number, n: number) => Math.round((100 * k) / n);
  let small = `${a.f.n} of ${s.n.scanned} tokens flagged on 7 Dec · registered engine v1 · preliminary: registered tests at 7 days`;
  if (final) {
    const r = registeredResults(s);
    const h3a = r.find((x) => x.id === "H3a")!;
    const K = r.filter((x) => x.significant).length;
    small = h3a.significant
      ? `Registered test (Fisher exact): Holm p${pIs(h3a.pHolm)} · ${K} of ${r.length} registered tests significant`
      : `Registered test (Fisher exact): not significant after Holm (p${pIs(h3a.pHolm)}) · ${K} of ${r.length} registered tests significant`;
  }
  return { h: hz.h, A: pct(a.f.deaths, a.f.deathN), B: pct(a.r.deaths, a.r.deathN), N: a.f.n, total: s.n.scanned, small, final };
}

// ---- Survival by launchpad (Addendum 12-dic §2): descriptive, the published death definition, no test ----
type SurvivalRow = { group: string; launchpad: string; dead: Record<string, boolean | null> };
export interface SurvivalLine {
  launchpad: string;
  n: number;
  enough: boolean;
  /** Per horizon: deaths among tokens with a recorded outcome, or null before that horizon. */
  byH: Record<number, { deaths: number; known: number } | null>;
}
const SURVIVAL_HORIZONS = [1, 3, 5, 7];
function survivalLine(label: string, rs: SurvivalRow[], minN: number): SurvivalLine {
  const byH: SurvivalLine["byH"] = {};
  for (const h of SURVIVAL_HORIZONS) {
    const known = rs.filter((r) => r.dead[`d${h}`] !== null && r.dead[`d${h}`] !== undefined);
    byH[h] = known.length ? { deaths: known.filter((r) => r.dead[`d${h}`]).length, known: known.length } : null;
  }
  return { launchpad: label, n: rs.length, enough: rs.length >= minN, byH };
}
/** Deaths at 1, 3, 5 and 7 days by launchpad (N >= minN, else "insufficient sample") and for the whole cohort. */
export function survivalByLaunchpad(rows: SurvivalRow[], minN = 20): { pads: SurvivalLine[]; all: SurvivalLine } {
  const cohort = rows.filter((r) => r.group === "cohort");
  const pads = [...new Set(cohort.map((r) => r.launchpad))]
    .map((p) => survivalLine(p, cohort.filter((r) => r.launchpad === p), minN))
    .sort((a, b) => Number(b.enough) - Number(a.enough) || b.n - a.n || a.launchpad.localeCompare(b.launchpad));
  return { pads, all: survivalLine("All cohort", cohort, 0) };
}

/** Home page's first study line: "{X} of 250 new launchpad tokens were dead after {h} days ({P}%)", latest horizon. */
export function deadLine(rows: SurvivalRow[]): { h: number; deaths: number; n: number; pct: number } | null {
  const all = survivalByLaunchpad(rows).all;
  for (const h of [...SURVIVAL_HORIZONS].reverse()) {
    const x = all.byH[h];
    if (x) return { h, deaths: x.deaths, n: x.known, pct: Math.round((100 * x.deaths) / x.known) };
  }
  return null;
}

// ---- Deaths by days since T0 (Addendum 12-dic (b) §1): registered outcomes only, the /report tables' own numbers ----
export interface CurvePoint { h: number; deaths: number; n: number; pct: number }
export interface CurveSeries { key: "synthetic" | "rest" | "control"; label: string; n: number; points: CurvePoint[] }
export interface DeathCurve {
  horizons: number[];
  due: { h: number; at: string }[];
  preliminary: boolean;
  series: CurveSeries[];
  /** Tokens of each series that already met the death definition at T0 (liquidity, volume or missing price in the
   *  frozen T0 market data; the price rule cannot apply at T0). Null without the cohort file. */
  atT0: Record<CurveSeries["key"], number> | null;
  /** A series whose share went down between two ready horizons (each horizon is an independent snapshot). */
  drop: { key: CurveSeries["key"]; label: string; from: CurvePoint; to: CurvePoint } | null;
}
type T0Market = { mint: string; group: "cohort" | "control"; t0: { priceUsd: number | null; liquidityUsd: number | null; volume24hUsd: number | null } };
/**
 * Share dead at each registered horizon (1, 3, 5, 7 d) for the synthetic holder bases of the registered engine v1, the
 * rest of the cohort and the control group, read from study.horizons (the source of the /report tables and of
 * /api/study/results). A horizon not yet due has no point; `due` gives its date. No point at day 0: under the published
 * definition some tokens already met a death criterion at T0, so the cohort was not alive by construction.
 */
export function deathCurve(s: Study | null, t0: string | null, entries: T0Market[] | null = null): DeathCurve | null {
  if (!s || !t0) return null;
  const T0 = Date.parse(t0);
  const ready = s.horizons.filter((h) => h.ready);
  const pt = (h: number, deaths: number, n: number): CurvePoint => ({ h, deaths, n, pct: n ? (100 * deaths) / n : 0 });
  const series = (key: CurveSeries["key"], label: string, pick: (hz: Study["horizons"][number]) => { deaths: number; n: number } | null): CurveSeries => {
    const points = ready.map((hz) => { const x = pick(hz); return x && x.n ? pt(hz.h, x.deaths, x.n) : null; }).filter((x): x is CurvePoint => !!x);
    return { key, label, n: points.at(-1)?.n ?? 0, points };
  };
  const syn = (flag: boolean) => (hz: Study["horizons"][number]) => { const g = hz.synthetic.find((x: Split) => x.synthetic === flag); return g ? { deaths: g.deaths, n: g.deathN } : null; };
  const all = [
    series("synthetic", "Synthetic holder base (engine v1, registered)", syn(true)),
    series("rest", "Rest of the cohort", syn(false)),
    series("control", "Control group (established tokens)", (hz) => ({ deaths: hz.control.deaths, n: hz.control.n })),
  ];
  let atT0: DeathCurve["atT0"] = null;
  if (entries?.length) {
    const synth = new Set(((s as { rows?: { mint: string; synthetic: boolean | null }[] }).rows ?? []).filter((r) => r.synthetic === true).map((r) => r.mint));
    const deadT0 = (e: T0Market) => e.t0.priceUsd === null || (e.t0.liquidityUsd !== null && e.t0.liquidityUsd < 5000) || (e.t0.volume24hUsd !== null && e.t0.volume24hUsd < 1000);
    atT0 = { synthetic: 0, rest: 0, control: 0 };
    for (const e of entries) if (deadT0(e)) atT0[e.group === "control" ? "control" : synth.has(e.mint) ? "synthetic" : "rest"]++;
  }
  let drop: DeathCurve["drop"] = null;
  for (const x of [...all].reverse()) for (let i = 1; i < x.points.length; i++) if (x.points[i].deaths < x.points[i - 1].deaths) drop = { key: x.key, label: x.label, from: x.points[i - 1], to: x.points[i] };
  return {
    horizons: s.horizons.map((h) => h.h),
    due: s.horizons.filter((h) => !h.ready).map((h) => ({ h: h.h, at: new Date(T0 + h.h * 86400_000 + 3600_000).toISOString() })),
    preliminary: !s.horizons.find((h) => h.h === 7)?.ready,
    series: all,
    atT0,
    drop,
  };
}
