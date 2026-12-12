import Link from "next/link";
import { Attribution } from "@/components/Attribution";
import { DeathCurveChart } from "@/components/DeathCurveChart";
import { getDb } from "@/lib/db";
import { cachedExploratory, cachedStudy, dryRunSource, HORIZONS } from "@/lib/analysis";
import { ALPHA, deathCurve, decileDeaths, pFmt, pIs, registeredResults, retPct, summarySentence, survivalByLaunchpad, type SurvivalLine } from "@/lib/verdicts";
import { loadCohortFile } from "@/lib/study";
import { DRY_RUN_MARK, STUDY_DRY_RUN } from "@/lib/dryRun";
import { median } from "@/lib/stats";

export const dynamic = "force-dynamic";
export const metadata = { title: "Study — Who really owns Solana's launchpad tokens · Holder X-Ray" };

const f1 = (x: number | null | undefined, suf = "") => (x === null || x === undefined || !Number.isFinite(x) ? "unknown" : `${x.toFixed(1)}${suf}`);
const pctRet = (x: number | null | undefined) => (x === null || x === undefined ? "—" : `${x >= 0 ? "+" : ""}${(x * 100).toFixed(0)}%`);
const pv = (p: number | null | undefined) => (p === null || p === undefined || !Number.isFinite(p) ? "—" : p < 0.001 ? "< 0.001" : p.toFixed(3));

export default function ReportPage() {
  const c = loadCohortFile();
  const d = getDb();
  const days = d.prepare("SELECT day, COUNT(*) AS n FROM snapshots WHERE mint NOT LIKE '%:%' GROUP BY day ORDER BY day").all() as { day: string; n: number }[];
  const s = c ? cachedStudy("v1") : null;
  const s11 = c ? cachedStudy("v1.1") : null;
  const s12 = c ? cachedStudy("v1.2") : null;
  const ex = c ? cachedExploratory() : null;
  const t0 = c ? Date.parse(c.t0) : 0;
  const due = (h: number) => new Date(t0 + h * 86400_000 + 3600_000).toISOString().slice(0, 16).replace("T", " ") + " UTC";

  // Histogram of hidden concentration (pts), fixed bins.
  const bins = [0, 0.01, 1, 2, 5, 10, 20, Infinity];
  const binLabel = ["< 0.01", "0.01–1", "1–2", "2–5", "5–10", "10–20", "≥ 20"];
  const hist = binLabel.map((_, i) => (s?.distribution || []).filter((v) => (i === 0 ? v < bins[1] : v >= bins[i] && v < bins[i + 1])).length);
  const maxH = Math.max(1, ...hist);
  const pad11 = (p: string) => s12?.launchpads.find((x) => x.launchpad === p) ?? null;

  return (
    <div className="space-y-10">
      <header>
        <p className="text-sm uppercase tracking-[0.2em] text-ray">Study · December 2026</p>
        <h1 className="mt-2 text-4xl font-semibold">Who really owns Solana&apos;s launchpad tokens</h1>
        <p className="mt-3 max-w-3xl text-mute">
          A pre-registered study: cohort rules, metrics, hypotheses and tests were committed before any data (
          <a className="underline" href="https://github.com/nikifers85/holder-xray/blob/main/docs/PREREG.md">PREREG.md</a>). This page recomputes
          itself from the stored daily data. Results are published whatever they show.
        </p>
      </header>

      {STUDY_DRY_RUN && (
        <p role="alert" className="sticky top-0 z-50 rounded-xl border-2 border-warn bg-warn/15 p-4 text-lg font-semibold text-warn">
          {DRY_RUN_MARK} · local dress rehearsal on a copy of the production data
          {dryRunSource() !== null ? `: the ${dryRunSource()}-day outcomes stand in for the 7-day ones` : ""}. Never published.
        </p>
      )}

      {s && s.n.scanned === 0 && (
        <p role="status" className="rounded-xl border border-hidden/60 bg-hidden/10 p-4 text-[15px]">
          This copy of the app has no study data (the study jobs run only in production, with <span className="num">RUN_JOBS=1</span>), so the figures
          below are empty. The live study: <a className="underline" href="https://holder-xray.up.railway.app/report">holder-xray.up.railway.app/report</a>.
        </p>
      )}

      {!c || !s || !s11 || !s12 || !ex ? (
        <p className="rounded-xl border border-line bg-panel p-6 text-mute">The cohort has not been frozen yet.</p>
      ) : (
        <>
          {s.n.scanned > 0 && (
            <section className="rounded-2xl border border-line bg-panel p-6">
              <p className="text-sm uppercase tracking-[0.18em] text-hidden">Headline so far · exposure only, no outcomes</p>
              <p className="mt-2 text-2xl font-semibold leading-snug">
                In {s12.headline.synthetic} of {s12.n.scanned} scanned tokens, one entity controls 20 or more of the 40 largest holder wallets.
              </p>
              <p className="mt-2 text-[15px] text-mute">
                Engine v1.2 (product engine). Registered engine v1: {s.headline.synthetic} of {s.n.scanned}; v1.1: {s11.headline.synthetic}. Median linked wallet
                share of the top-40 person wallets: v1.2 {sh(s12.headline.medianLinkedShare)}, v1.1 {sh(s11.headline.medianLinkedShare)}, v1 {sh(s.headline.medianLinkedShare)}.
              </p>
              <p className="mt-3 rounded-lg border border-(--color-hidden)/50 px-3 py-2 text-[15px]">
                Engine v1.2 merges wallets only through links whose manual precision is 0.9 or more: same first funder through relays (30/30), one
                funder creating new wallets within 24 h (30/30), and two independent signals on the same wallets (29/30). Direct token transfers
                (21/30), a common token sender (18/30) and launch-block buyers (2/30) alone are shown as weak links and never merge. v1.2 was defined on
                8 Dec, after the 1-day table below was public; the registered tests stay on v1.{" "}
                <a className="underline" href="https://github.com/nikifers85/holder-xray/blob/main/docs/AUDIT-v1.2.md">Audit v1.2</a> ·{" "}
                <a className="underline" href="https://github.com/nikifers85/holder-xray/blob/main/docs/AUDIT-v1.1.md">Audit v1.1</a>
              </p>
            </section>
          )}

          {s.n.scanned > 0 && <FinalResults s={s} ex={ex} due={due(7)} />}

          <section className="grid gap-4 sm:grid-cols-3">
            <Card label="Cohort frozen (T0)" value={`${c.t0.slice(0, 16).replace("T", " ")} UTC`} />
            <Card label="Tokens" value={`${c.cohort.length} + ${c.control.length} control`} />
            <Card label="Baseline entity scans (cohort)" value={`${s.n.scanned} / ${s.n.cohort}`} />
          </section>

          <section>
            <h2 className="text-2xl font-semibold">Hidden concentration at T0 <EngineTag v="v1" /></h2>
            <p className="mt-1 text-sm text-mute">Real top-10 minus naive top-10, in percentage points of supply. A lower bound: only CoinGecko&apos;s top 40 holders are analysed. N = {s.n.scanned} scanned cohort tokens{s.n.scanned < s.n.cohort ? " so far" : ""}.</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <Card
                label="Median hidden concentration"
                value={s.headline.medianHidden.median === null ? "unknown" : `+${s.headline.medianHidden.median.toFixed(2)} pts`}
                note={s.headline.medianHidden.lo !== null ? `95% CI ${s.headline.medianHidden.lo.toFixed(2)} to ${s.headline.medianHidden.hi!.toFixed(2)} (bootstrap)` : undefined}
              />
              <Card label="Tokens with any hidden concentration" value={f1(s.headline.pctWithHidden, "%")} />
              <Card label="One entity ≥ 10% of supply across ≥ 3 wallets" value={f1(s.headline.pctBigSpread, "%")} />
            </div>
            {s.distribution.length > 0 && (
              <div className="mt-4 rounded-2xl border border-line bg-panel p-4">
                <p className="text-sm font-semibold">Distribution (tokens per bin, pts)</p>
                <div className="mt-3 flex h-40 gap-2">
                  {hist.map((n, i) => (
                    <div key={binLabel[i]} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${binLabel[i]} pts: ${n} tokens`}>
                      <span className="num text-xs text-mute">{n}</span>
                      <div className="w-full rounded-t bg-hidden" style={{ height: `${(n / maxH) * 85}%`, minHeight: n ? 2 : 0 }} />
                    </div>
                  ))}
                </div>
                <div className="mt-1 flex gap-2">{binLabel.map((l) => <span key={l} className="num flex-1 text-center text-xs text-mute">{l}</span>)}</div>
              </div>
            )}
          </section>

          <section>
            <h2 className="text-2xl font-semibold">Synthetic holder bases, coverage and families <EngineTag v="v1" /></h2>
            <div className="mt-3 grid gap-4 sm:grid-cols-3">
              <Card label="Synthetic holder base (one entity ≥ 20 of the top-40 wallets)" value={`${s.headline.synthetic} of ${s.n.scanned} scanned`} note={`${s.n.cohort} in the cohort`} />
              <Card label="Median linked wallet share (top 40)" value={s.headline.medianLinkedShare === null ? "unknown" : `${(s.headline.medianLinkedShare * 100).toFixed(0)}%`} />
              <Card label="Mean coverage (first funder found)" value={s.headline.meanCoverage === null ? "unknown" : `${(s.headline.meanCoverage * 100).toFixed(0)}%`} note={`${s.n.covered} tokens with coverage ≥ 50%`} />
            </div>
            <p className="mt-3 text-sm text-mute">
              Token families: tokens whose top holders share wallets, funders or relays (one hop up included). {s.families.count} families among {s.n.scanned} scanned tokens;{" "}
              {s.families.multiTokenFamilies} families span {s.families.tokensInMultiTokenFamilies} tokens. Sizes: {s.families.sizes.filter((x) => x >= 2).join(", ") || "none yet"}.
              Tokens of one family are not independent observations: every test is repeated with one observation per family.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold">Engines v1 (registered), v1.1 and v1.2 side by side</h2>
            <p className="mt-1 text-[15px] text-mute">
              v1.1 (8 Dec): exchanges (public labels) and high-volume services (on-chain rule) never link wallets; direct funding links only new wallets
              funded within 24 h; wallets in the top 40 of many tokens never connect tokens. v1.2 (8 Dec, after the 1-day table): only links with
              audited precision ≥ 0.9 merge. Same stored evidence, no new data. <Link className="underline" href="/method#engine">Method</Link>
            </p>
            <div className="mt-3 overflow-x-auto rounded-2xl border border-line bg-panel p-4">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-mute"><tr><th className="py-1">Measure (exposure at T0)</th><th className="text-right">v1 (registered)</th><th className="text-right">v1.1</th><th className="text-right">v1.2</th></tr></thead>
                <tbody>
                  {[
                    ["Synthetic holder bases, cohort", `${s.headline.synthetic} / ${s.n.scanned}`, `${s11.headline.synthetic} / ${s11.n.scanned}`, `${s12.headline.synthetic} / ${s12.n.scanned}`],
                    ["Median linked wallet share, cohort", sh(s.headline.medianLinkedShare), sh(s11.headline.medianLinkedShare), sh(s12.headline.medianLinkedShare)],
                    ["Median hidden concentration, cohort (pts)", f2(s.headline.medianHidden.median), f2(s11.headline.medianHidden.median), f2(s12.headline.medianHidden.median)],
                    ["Synthetic holder bases, control group", ctl(s.rows), ctl(s11.rows), ctl(s12.rows)],
                    ["Median linked wallet share, control group", sh(ctlShare(s.rows)), sh(ctlShare(s11.rows)), sh(ctlShare(s12.rows))],
                  ].map(([k, a, b, d]) => (
                    <tr key={k} className="num border-t border-line"><td className="py-1.5 font-sans">{k}</td><td className="text-right">{a}</td><td className="text-right">{b}</td><td className="text-right">{d}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <h2 className="text-2xl font-semibold">By launchpad</h2>
            <p className="mt-1 text-[15px] text-mute">Hidden concentration: engine v1 (registered). Linked share and synthetic bases: v1 / v1.2.</p>
            <div className="mt-3 overflow-x-auto rounded-2xl border border-line bg-panel p-4">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-mute"><tr><th className="py-1">Launchpad</th><th className="text-right">Scanned / in cohort</th><th className="text-right">Median hidden (pts)</th><th className="text-right">Median linked share v1 / v1.2</th><th className="text-right">Synthetic holder base v1 / v1.2</th></tr></thead>
                <tbody>
                  {s.launchpads.map((r) => (
                    <tr key={r.launchpad} className="num border-t border-line">
                      <td className="py-1.5 font-sans">{r.launchpad}</td><td className="text-right">{r.n} / {r.inCohort}</td>
                      {r.enough ? (
                        <>
                          <td className="text-right">+{r.medianHidden!.toFixed(2)}</td>
                          <td className="text-right">{(r.medianLinkedShare! * 100).toFixed(0)}% / {pad11(r.launchpad)?.medianLinkedShare !== null && pad11(r.launchpad) ? `${(pad11(r.launchpad)!.medianLinkedShare! * 100).toFixed(0)}%` : "—"}</td>
                          <td className="text-right">{r.pctSynthetic!.toFixed(0)}% / {pad11(r.launchpad)?.pctSynthetic != null ? `${pad11(r.launchpad)!.pctSynthetic!.toFixed(0)}%` : "—"}</td>
                        </>
                      ) : (
                        <td colSpan={3} className="text-right font-sans text-mute">insufficient sample (N &lt; 20)</td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <SurvivalTable s={survivalByLaunchpad(s.rows)} due={due} />

          <section>
            <h2 className="text-2xl font-semibold">What happened next, by group of hidden concentration <EngineTag v="v1" /></h2>
            <p id="death" className="mt-1 scroll-mt-4 text-sm text-mute">Return = CoinGecko hourly close at T0 + h over the close at T0. Death = liquidity &lt; $5k, 24 h volume &lt; $1k, price ≤ 10% of T0, or gone from CoinGecko. Groups are cut at the 20/40/60/80th percentiles of hidden concentration and a tie is never
              split, so every token with the same value is in the same group and groups differ in size (G1 = no hidden
              concentration; G5 = above the 80th percentile).</p>
            <div className="mt-3 space-y-4">
              {s.horizons.map((hz) => (
                <div key={hz.h} data-horizon={hz.h} data-ready={hz.ready ? "1" : "0"} className="overflow-x-auto rounded-2xl border border-line bg-panel p-4">
                  <p className="font-semibold">{hz.h} day{hz.h > 1 ? "s" : ""}{hz.h === 7 ? " (primary)" : ""}{hz.h === 7 && dryRunSource() !== null ? ` · DRY RUN (${dryRunSource()}-day data)` : ""}</p>
                  {!hz.ready ? (
                    <p className="mt-1 text-sm text-mute">Available after {due(hz.h)}.</p>
                  ) : (
                    <table className="mt-2 w-full text-sm">
                      <thead className="text-left text-xs text-mute"><tr><th className="py-1">Group</th><th className="text-right">N</th><th className="text-right">Hidden range (pts)</th><th className="text-right">Median return [95% CI]</th><th className="text-right">Deaths</th></tr></thead>
                      <tbody>
                        {hz.groups.map((q) => (
                          <tr key={q.label} className="num border-t border-line">
                            <td className="py-1.5 font-sans">{q.label}</td><td className="text-right">{q.n}</td>
                            <td className="text-right">{`${q.valueRange[0].toFixed(2)}–${q.valueRange[1].toFixed(2)}`}</td>
                            <td className="text-right">{pctRet(q.medianReturn.median)} [{pctRet(q.medianReturn.lo)}, {pctRet(q.medianReturn.hi)}]</td>
                            <td className="text-right">{q.deaths} / {q.deathN}</td>
                          </tr>
                        ))}
                        <tr className="num border-t border-line text-mute">
                          <td className="py-1.5 font-sans">Control (large caps)</td><td className="text-right">{hz.control.n}</td><td className="text-right">—</td>
                          <td className="text-right">{pctRet(hz.control.medianReturn.median)} [{pctRet(hz.control.medianReturn.lo)}, {pctRet(hz.control.medianReturn.hi)}]</td>
                          <td className="text-right">{hz.control.deaths} / {hz.control.n}</td>
                        </tr>
                      </tbody>
                    </table>
                  )}
                  {hz.ready && hz.groups.length < 5 && (
                    <p className="mt-1 text-xs text-mute">
                      Not shown: {["G1", "G2", "G3", "G4", "G5"].filter((g) => !hz.groups.some((x) => x.label === g)).join(", ")} (empty: its percentile range falls inside a tie, here the tokens with no hidden concentration).
                    </p>
                  )}
                </div>
              ))}
            </div>
            <QuintileNote s={s} />
            {(() => { const curve = deathCurve(s, c?.t0 ?? null, c ? [...c.cohort, ...c.control] : null); return curve && curve.series.some((x) => x.points.length) ? <DeathCurveChart curve={curve} className="mt-4" /> : null; })()}
            <SyntheticDeaths s={s} s12={s12} />
          </section>

          <ControlReview rows12={s12.rows} rows1={s.rows} />

          <section>
            <h2 className="text-2xl font-semibold">Final table: pre-registered hypotheses</h2>
            <p className="mt-1 text-[15px] text-mute">
              Holm-adjusted p-values (one-sided, as registered). The registered engine is v1; v1.2 is robustness, defined after the 1-day table was public.
              Published as registered whatever they show.
            </p>
            <FinalTable s={s} s12={s12} ready={!!s.horizons.find((h) => h.h === 7)?.ready} due={due(7)} />
          </section>

          <section>
            <h2 className="text-2xl font-semibold">Pre-registered tests in detail</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-mute">
              <li><b className="text-text">H1</b>: tokens with more hidden concentration at T0 have a lower 7-day return (Spearman, one-sided) and more deaths at 7 days (top vs bottom quintile, Fisher exact, one-sided).</li>
              <li><b className="text-text">H2</b>: tokens where a multi-wallet entity&apos;s summed balance fell by ≥ 10% between T0 and T0 + 48 h have a lower return from 48 h to 7 days (Mann–Whitney U, one-sided).</li>
              <li><b className="text-text">H3</b> (secondary, added 7 Dec before any outcome data): tokens with a synthetic holder base have more deaths (Fisher) and a lower 7-day return (Mann–Whitney) at 7 days. Own Holm family.</li>
            </ul>
            {!s.horizons.find((h) => h.h === 7)?.ready ? (
              <p className="mt-3 rounded-xl border border-line bg-panel p-4 text-sm text-mute">The tests use the 7-day outcome: available after {due(HORIZONS[HORIZONS.length - 1])}. Nothing is computed early.</p>
            ) : (
              <div className="mt-3 space-y-4">
                <TestTable title="As registered (all scanned cohort tokens)" t={s.tests} h3={s.h3} />
                <TestTable title={`Restricted to coverage ≥ 50% (${s.n.covered} tokens)`} t={s.testsCoverage50} h3={s.h3Coverage50} />
                <TestTable title={`Robustness: one observation per token family (${s.robustness.familyLevel.n} families)`} t={s.robustness.familyLevel.registered} h3={s.robustness.familyLevel.h3} />
                <div className="rounded-2xl border border-line bg-panel p-4 text-sm">
                  <p className="font-semibold">Robustness: cluster bootstrap over families ({s.robustness.clusterBootstrap.reps.toLocaleString("en-US")} resamples, 95% intervals)</p>
                  <ul className="num mt-2 space-y-1 text-mute">
                    <li>H1 Spearman ρ: {ci(s.robustness.clusterBootstrap.rho)}</li>
                    <li>H2 difference of medians (flagged − not): {ci(s.robustness.clusterBootstrap.h2MedianDiff, true)}</li>
                    <li>H3 death-rate difference (synthetic − not): {ci(s.robustness.clusterBootstrap.h3DeathRateDiff, true)}</li>
                    <li>H3 difference of median 7-day returns: {ci(s.robustness.clusterBootstrap.h3MedianReturnDiff, true)}</li>
                  </ul>
                </div>
                <TestTable title="Robustness: engine v1.1 (PREREG change of 8 Dec), all scanned cohort tokens" t={s11.tests} h3={s11.h3} />
                <TestTable title="Robustness: engine v1.2 (8 Dec, defined after the 1-day table was public), all scanned cohort tokens" t={s12.tests} h3={s12.h3} />
                <p className="text-xs text-mute">α = 0.05 after Holm correction: H1–H2 (three tests) and H3 (two tests) are separate families. Confirmatory tests use engine v1 (commit {s.engine.commit}). A correlation is not a cause.</p>
              </div>
            )}
            <RehearsalNote />
          </section>

          <Exploratory ex={ex} due={due(7)} />

          <section className="rounded-2xl border border-line bg-panel p-5 text-sm text-mute">
            <h2 className="text-lg font-semibold text-text">Limitations</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Survivorship: only tokens alive at T0 with ≥ $10k liquidity and volume are included.</li>
              <li>Horizon of 7 days and N ≈ {c.cohort.length}; small effects will not be detected.</li>
              <li>Only the top 40 holders are analysed, so hidden concentration is a lower bound. CoinGecko&apos;s top holders index is in beta.</li>
              <li>Linked wallets indicate probable common control from on-chain evidence, not identity.</li>
              <li>Baseline scans run after T0 under a daily RPC budget; evidence dated after T0 is excluded from the exposure.</li>
            </ul>
            <p className="mt-3">Daily snapshots: {days.map((x) => `${x.day} (${x.n})`).join(", ") || "none yet"}. Data: <a className="underline" href="/api/study/results">results JSON</a> · <a className="underline" href="/api/study/cohort">frozen cohort</a>.</p>
          </section>

          <section>
            <details className="rounded-2xl border border-line bg-panel p-4">
              <summary className="cursor-pointer font-semibold">All {s.rows.length} tokens</summary>
              <div className="mt-3 max-h-[480px] overflow-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-mute"><tr><th className="py-1">Token</th><th>Group</th><th>Launchpad</th><th className="text-right">Naive</th><th className="text-right">Real</th><th className="text-right">Hidden</th>{HORIZONS.map((h) => <th key={h} className="text-right">{h} d</th>)}</tr></thead>
                  <tbody>
                    {[...s.rows].sort((a, b) => (b.hidden ?? -1) - (a.hidden ?? -1)).map((r) => (
                      <tr key={r.mint} className="num border-t border-line">
                        <td className="py-1 font-sans"><Link className="underline hover:text-ray" href={`/t/${r.mint}`}>{r.symbol}</Link></td>
                        <td className="font-sans text-mute">{r.group}</td><td className="font-sans text-mute">{r.launchpad}</td>
                        {r.scanned ? (
                          <><td className="text-right">{f1(r.naive)}</td><td className="text-right">{f1(r.real)}</td><td className="text-right text-hidden">{`+${r.hidden!.toFixed(2)}`}</td></>
                        ) : (
                          <td colSpan={3} className="text-right font-sans text-mute">pending scan</td>
                        )}
                        {HORIZONS.map((h) => <td key={h} className="text-right">{r.dead[`d${h}`] ? "dead" : pctRet(r.ret[`d${h}`])}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </section>
        </>
      )}
      <Attribution logo />
    </div>
  );
}

const sh = (x: number | null | undefined) => (x === null || x === undefined ? "unknown" : `${(x * 100).toFixed(0)}%`);
const f2 = (x: number | null | undefined) => (x === null || x === undefined ? "unknown" : `+${x.toFixed(2)}`);
type Row = { group: string; synthetic: boolean | null; linkedShare: number | null };
const ctl = (rows: Row[]) => { const c = rows.filter((r) => r.group === "control" && r.synthetic !== null); return `${c.filter((r) => r.synthetic).length} / ${c.length}`; };
const ctlShare = (rows: Row[]) => { const v = rows.filter((r) => r.group === "control" && r.linkedShare !== null).map((r) => r.linkedShare!).sort((a, b) => a - b); return v.length ? median(v) : null; };

function Card({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-xl border border-line bg-panel p-4">
      <p className="text-sm text-mute">{label}</p>
      <p className="num mt-1 text-xl">{value}</p>
      {note && <p className="mt-1 text-xs text-mute">{note}</p>}
    </div>
  );
}

type Tests = ReturnType<typeof cachedStudy>["tests"];
type H3 = ReturnType<typeof cachedStudy>["h3"];
type Ci = { lo: number; hi: number; n: number } | null;

function ci(c: Ci, asPct = false) {
  if (!c) return "not enough data";
  const f = (v: number) => (asPct ? `${(v * 100).toFixed(1)}%` : v.toFixed(2));
  return `${f(c.lo)} to ${f(c.hi)}`;
}

function TestTable({ title, t, h3 }: { title: string; t: Tests; h3: H3 }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-panel p-4">
      <p className="text-sm font-semibold">{title}</p>
      <table className="mt-2 w-full text-sm">
        <thead className="text-left text-xs text-mute"><tr><th className="py-1">Test</th><th className="text-right">N</th><th className="text-right">Statistic</th><th className="text-right">p (one-sided)</th><th className="text-right">p (Holm)</th></tr></thead>
        <tbody className="num">
          <tr className="border-t border-line"><td className="py-1.5 font-sans">H1 · Spearman, hidden vs 7-day return</td><td className="text-right">{t.h1Spearman.n}</td><td className="text-right">ρ = {f1(t.h1Spearman.rho)}</td><td className="text-right">{pv(t.h1Spearman.p)}</td><td className="text-right">{pv(t.h1Spearman.pHolm)}</td></tr>
          <tr className="border-t border-line"><td className="py-1.5 font-sans">H1 · Fisher, deaths top vs bottom quintile</td><td className="text-right">{t.h1Fisher.q5.n} + {t.h1Fisher.q1.n}</td><td className="text-right">{t.h1Fisher.q5.deaths}/{t.h1Fisher.q5.n} vs {t.h1Fisher.q1.deaths}/{t.h1Fisher.q1.n}</td><td className="text-right">{pv(t.h1Fisher.p)}</td><td className="text-right">{pv(t.h1Fisher.pHolm)}</td></tr>
          <tr className="border-t border-line"><td className="py-1.5 font-sans">H2 · Mann–Whitney, return 48 h→7 d</td><td className="text-right">{t.h2MannWhitney.nA} + {t.h2MannWhitney.nB}</td><td className="text-right">medians {pctRet(t.h2MannWhitney.medianFlagged)} vs {pctRet(t.h2MannWhitney.medianNotFlagged)}</td><td className="text-right">{pv(t.h2MannWhitney.p)}</td><td className="text-right">{pv(t.h2MannWhitney.pHolm)}</td></tr>
          <tr className="border-t border-line"><td className="py-1.5 font-sans">H3 · Fisher, deaths synthetic vs not</td><td className="text-right">{h3.fisher.flagged.n} + {h3.fisher.notFlagged.n}</td><td className="text-right">{h3.fisher.flagged.deaths}/{h3.fisher.flagged.n} vs {h3.fisher.notFlagged.deaths}/{h3.fisher.notFlagged.n}</td><td className="text-right">{pv(h3.fisher.p)}</td><td className="text-right">{pv(h3.fisher.pHolm)}</td></tr>
          <tr className="border-t border-line"><td className="py-1.5 font-sans">H3 · Mann–Whitney, 7-day return synthetic vs not</td><td className="text-right">{h3.mannWhitney.nA} + {h3.mannWhitney.nB}</td><td className="text-right">medians {pctRet(h3.mannWhitney.medianFlagged)} vs {pctRet(h3.mannWhitney.medianNotFlagged)}</td><td className="text-right">{pv(h3.mannWhitney.p)}</td><td className="text-right">{pv(h3.mannWhitney.pHolm)}</td></tr>
        </tbody>
      </table>
    </div>
  );
}

function EngineTag({ v }: { v: "v1" | "v1.1" | "v1.2" }) {
  return (
    <span className="ml-2 align-middle rounded border border-line px-2 py-0.5 text-xs font-normal uppercase tracking-wider text-mute">
      engine {v}{v === "v1" ? " · registered" : ""}
    </span>
  );
}

type StudyT = ReturnType<typeof cachedStudy>;

function FinalTable({ s, s12, ready, due }: { s: StudyT; s12: StudyT; ready: boolean; due: string }) {
  const rows: [string, (x: StudyT) => number][] = [
    ["H1 · Spearman: more hidden concentration, lower 7-day return", (x) => x.tests.h1Spearman.pHolm],
    ["H1 · Fisher: more deaths in the top quintile than in the bottom", (x) => x.tests.h1Fisher.pHolm],
    ["H2 · Mann–Whitney: entity balance −10% by 48 h, lower return 48 h→7 d", (x) => x.tests.h2MannWhitney.pHolm],
    ["H3 · Fisher: more deaths with a synthetic holder base", (x) => x.h3.fisher.pHolm],
    ["H3 · Mann–Whitney: lower 7-day return with a synthetic holder base", (x) => x.h3.mannWhitney.pHolm],
  ];
  return (
    <div className="mt-3 overflow-x-auto rounded-2xl border border-line bg-panel p-4">
      <table className="w-full text-[15px]">
        <thead className="text-left text-sm text-mute"><tr><th className="py-1">Hypothesis · test</th><th className="text-right">Registered engine (v1)</th><th className="text-right">v1.2</th></tr></thead>
        <tbody className="num">
          {rows.map(([k, f]) => (
            <tr key={k} className="border-t border-line">
              <td className="py-2 font-sans">{k}</td>
              <td className="text-right">{ready ? `p = ${pv(f(s))}` : <span className="font-sans text-mute">after {due}</span>}</td>
              <td className="text-right">{ready ? `p = ${pv(f(s12))}` : <span className="font-sans text-mute">after {due}</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-sm text-mute">α = 0.05 after Holm (H1–H2 one family of three tests, H3 its own family of two). A correlation is not a cause.</p>
    </div>
  );
}

type Ex = ReturnType<typeof cachedExploratory>;
function DeathCell({ d, h }: { d: { deaths: number; known: number }; h: number }) {
  return <td className="text-right" data-ex-h={h} data-known={d.known}>{d.known ? `${d.deaths}/${d.known}` : "—"}</td>;
}
function ExTable({ id, title, groups, statLabel, fmt }: { id: string; title: string; groups: Ex["e1"]["deciles"]; statLabel?: string; fmt?: (x: number) => string }) {
  return (
    <div data-ex={id} className="overflow-x-auto rounded-2xl border border-line bg-panel p-4">
      <p className="font-semibold">{title}</p>
      <table className="mt-2 w-full text-[15px]">
        <thead className="text-left text-sm text-mute">
          <tr><th className="py-1">Group</th><th className="text-right">N</th>{statLabel && <th className="text-right">{statLabel}</th>}<th className="text-right">Deaths 1 d</th><th className="text-right">3 d</th><th className="text-right">5 d</th><th className="text-right">7 d</th></tr>
        </thead>
        <tbody className="num">
          {groups.map((g) => (
            <tr key={g.label} className="border-t border-line">
              <td className="py-1.5 font-sans">{g.label}</td><td className="text-right">{g.n}</td>
              {statLabel && <td className="text-right">{g.stat === null ? "—" : fmt ? fmt(g.stat) : g.stat.toFixed(1)}</td>}
              <DeathCell d={g.d1} h={1} /><DeathCell d={g.d3} h={3} /><DeathCell d={g.d5} h={5} /><DeathCell d={g.d7} h={7} />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Exploratory({ ex, due }: { ex: Ex; due: string }) {
  return (
    <section>
      <h2 className="text-2xl font-semibold">Exploratory analyses</h2>
      <p className="mt-1 max-w-3xl text-[15px] text-mute">
        Written on 8 Dec <b className="text-text">after the 1-day results were seen</b> (at 1 day, more deaths among tokens with no hidden concentration
        than among the most concentrated, the opposite direction to H1; see the table by group above) and before the 3-, 5- and 7-day outcomes. Thresholds and tests were fixed that day and nothing is added later (
        <a className="underline" href="https://github.com/nikifers85/holder-xray/blob/main/docs/EXPLORATORY.md">EXPLORATORY.md</a>). Two-sided tests at
        7 days, Holm over the 8 tests. They do not replace the registered tests above. N = {ex.n} cohort tokens.
      </p>
      <div className="mt-3 overflow-x-auto rounded-2xl border border-line bg-panel p-4">
        <table className="w-full text-[15px]">
          <thead className="text-left text-sm text-mute"><tr><th className="py-1">Test</th><th className="text-right">p (two-sided)</th><th className="text-right">p (Holm)</th></tr></thead>
          <tbody className="num">
            {ex.tests.map((t) => (
              <tr key={t.id} className="border-t border-line">
                <td className="py-1.5 font-sans"><b>{t.id}</b> · {t.label}</td>
                <td className="text-right">{ex.ready ? pv(t.p) : <span className="font-sans text-mute">after {due}</span>}</td>
                <td className="text-right">{ex.ready ? pv(t.pHolm) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <ExTable id="E1" title="E1 · Deaths by decile of naive top-10 (D10 = most concentrated)" groups={ex.e1.deciles} statLabel="Median naive top-10 %" />
        <div className="space-y-4">
          <ExTable id="E2" title={`E2 · "Uniform balances": ≥ 20 of the top-40 person wallets within ±1% of one balance (CoinGecko at T0)`} groups={ex.e2.groups} />
          <ExTable id="E3" title="E3 · Deaths by tercile of top-40 wallets with no DEX buys (CoinGecko PnL)" groups={ex.e3.terciles} statLabel="Median share" fmt={(x) => `${(x * 100).toFixed(0)}%`} />
          <ExTable id="E4" title="E4 · Synthetic holder bases under engine v1.2" groups={ex.e4.groups} />
        </div>
      </div>
    </section>
  );
}

/** Control group (established tokens): what their linked groups are, and the manual review of 8 Dec. */
function ControlReview({ rows12, rows1 }: { rows12: StudyT["rows"]; rows1: StudyT["rows"] }) {
  const c12 = rows12.filter((r) => r.group === "control" && r.scanned);
  const c1 = rows1.filter((r) => r.group === "control" && r.scanned);
  const linked12 = c12.filter((r) => (r.linkedShare ?? 0) > 0);
  return (
    <section>
      <h2 className="text-2xl font-semibold">Control group: what its linked wallets are</h2>
      <p className="mt-1 max-w-3xl text-[15px] text-mute">
        {c12.length} established tokens (PUMP, JUP, BONK, WIF, TRUMP…). In the registered engine, {c1.filter((r) => r.synthetic).length} had a synthetic holder
        base and the median linked wallet share was {sh(ctlShare(rows1))}; under v1.2, {c12.filter((r) => r.synthetic).length}
        {c12.some((r) => r.synthetic) ? ` (${c12.filter((r) => r.synthetic).map((r) => r.symbol).join(", ")})` : ""} and {sh(ctlShare(rows12))} ({linked12.length} tokens with any linked wallets).
        The control is shown as the engine computes it; the manual review on 8 Dec (docs/AUDIT-v1.2.md) explains what the linked groups are:
      </p>
      <ul className="mt-3 max-w-4xl list-disc space-y-2 pl-5 text-[15px] leading-relaxed">
        <li>
          <b>Unlabelled exchange wallets.</b> In v1 the same three funding roots (<span className="num">F7RkX6Y1…</span>, <span className="num">9cNE6KBg…</span>,{" "}
          <span className="num">FWznbcNX…</span>) joined wallets of PUMP, JUP, RAY, ZBCN, USELESS and Fartcoin through a common token sender: the profile of an
          exchange&apos;s withdrawal wallets. These were S2-only links; they no longer merge in v1.2.
        </li>
        <li>
          <b>Issuer treasuries and allocations.</b> Wormhole (14 wallets of ~60.5M W each, funded with 0.01 SOL by one wallet on 19–20 Mar 2024),
          Seeker (10 wallets of 50.0M SKR, 15 Jan 2026), DoubleZero (two sets of 4 wallets with round allocations), INF8 (round tranches of 50M,
          20M, 10M) and Zebec (a 20% treasury wallet and its sub-wallets). One owner, correctly linked, but the owner is the project itself.
        </li>
        <li>
          <b>PRIZE</b> (synthetic in v1, v1.1 and v1.2): 32 wallets holding 99% of the supply in round tranches (10%, 3%, 2%), each funded
          with 0.3 SOL by <span className="num">Hq4Wa3Kz…</span> on 13 Feb or 18 Mar 2026, none with a DEX buy. <b>OZA</b> (synthetic in v1 and v1.1):
          wallets holding exactly 9.00% each, funded by three related wallets, plus a distributor that sent OZA to 47 top holders. Both look like
          issuer allocations rather than a crowd of buyers, but that is an inference, not a public label: their five funding and distribution
          wallets carry the registry note <i>issuer-like allocation pattern, inferred</i>, which is shown and changes nothing. PRIZE stays a synthetic
          base in the counts above.
        </li>
        <li>
          <b>Correction (9 Dec).</b> On 8 Dec those five addresses had been entered as <i>issuer allocation</i> with engine effect, which cleaned only
          the control group (2 → 0 synthetic) and was never applied to the cohort. Withdrawn on 9 Dec: a registry entry changes the engine only with a
          public label and a stored source URL, or an objective on-chain rule (program account, pool, high-volume rule). The cohort figures did not
          change (v1.2: 30 synthetic bases before and after).
        </li>
      </ul>
      <Attribution className="mt-3" />
    </section>
  );
}

/** Final results in sentences: fills itself once the 7-day outcome exists (14 Dec ~11:53 UTC). */
function FinalResults({ s, ex, due }: { s: StudyT; ex: Ex; due: string }) {
  const ready = !!s.horizons.find((h) => h.h === 7)?.ready;
  const dry = dryRunSource();
  if (!ready) {
    return (
      <section id="results" className="rounded-2xl border border-line bg-panel p-6">
        <p className="text-sm uppercase tracking-[0.18em] text-ray">Final results · 7 days</p>
        <p className="mt-2 text-xl">Published here automatically after {due}: the result of each of the five registered tests with its Holm-adjusted p-value, whatever it shows.</p>
      </section>
    );
  }
  const r = registeredResults(s);
  const d = decileDeaths(ex);
  const summary = summarySentence(s, ex);
  const ft = s.tests.h1FisherTies;
  return (
    <section id="results" className={`rounded-2xl border p-6 ${dry !== null ? "border-dashed border-hidden" : "border-ray-dim bg-panel"}`}>
      {dry !== null && (
        <p role="status" className="mb-3 rounded-lg bg-hidden/15 px-3 py-2 text-[15px] font-semibold text-hidden">
          DRY RUN: {dry}-day outcomes placed in the 7-day slot to test this section locally. Not the study result and never published.
        </p>
      )}
      <p className="text-sm uppercase tracking-[0.18em] text-ray">Final results · 7 days · registered engine v1</p>
      {summary && <p className="mt-2 text-2xl font-semibold leading-snug">{summary}</p>}
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-[15px]">
          <thead className="text-left text-sm text-mute"><tr><th className="py-1">Registered test</th><th>Result</th><th className="text-right">p</th><th className="text-right">p (Holm)</th><th className="text-right">α = {ALPHA}</th></tr></thead>
          <tbody>
            {r.map((x) => (
              <tr key={x.id} className="border-t border-line align-top">
                <td className="py-2 pr-3"><b>{x.id}</b> · {x.label}</td>
                <td className="num pr-3 text-mute">{x.detail}</td>
                <td className="num text-right">{pFmt(x.p)}</td>
                <td className="num text-right">{pFmt(x.pHolm)}</td>
                <td className={`text-right font-semibold ${x.significant ? "text-ray" : "text-mute"}`}>{x.significant === null ? "n/a" : x.significant ? "significant" : "not significant"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-sm text-mute">
        One-sided, as registered; Holm within each registered family (H1a, H1b, H2; H3a, H3b). PREREG.md gives no rule that turns these five tests into one
        verdict per hypothesis, so each test is reported on its own. A correlation is not a cause.
      </p>
      <p className="mt-2 text-sm text-mute">
        Sensitivity for H1b (10 Dec, not in the Holm family): with ties never split, deaths {ft.top.deaths}/{ft.top.n} above the 80th percentile of
        hidden concentration vs {ft.bottom.deaths}/{ft.bottom.n} at or below the 20th, Fisher one-sided p{pIs(ft.p)}.
      </p>
      <div className="mt-5">
        <p className="font-semibold">Exploratory · deaths at 7 days by decile of naive top-10 (D10 = most concentrated)</p>
        <p className="text-sm text-mute">E1 in EXPLORATORY.md, written after the 1-day results; two-sided, Holm over 8 tests: E1a p{pIs(ex.tests[0]?.pHolm)}, E1b p{pIs(ex.tests[1]?.pHolm)}.</p>
        <div className="mt-3 flex h-56 items-end gap-2" role="img" aria-label="Death rate at 7 days by decile of naive top-10">
          {d.map((x) => (
            <div key={x.label} className="flex h-full flex-1 flex-col items-center justify-end">
              <span className="num text-xs text-mute">{x.known ? `${x.deaths}/${x.known}` : "—"}</span>
              <div className="mt-1 w-full rounded-t bg-hidden/80" style={{ height: `${Math.max(2, (x.rate ?? 0) * 100)}%` }} />
              <span className="num mt-1 text-xs">{x.label}</span>
            </div>
          ))}
        </div>
      </div>
      <Attribution className="mt-4" />
    </section>
  );
}

/** Descriptive H3 split by horizon (Addendum 11-dic (b) §C.2): the figures the home page quotes, shown here too. */
function SyntheticDeaths({ s, s12 }: { s: StudyT; s12: StudyT }) {
  const cell = (st: StudyT, h: number, flag: boolean) => {
    const hz = st.horizons.find((x) => x.h === h);
    const g = hz?.ready ? hz.synthetic.find((x) => x.synthetic === flag) : null;
    return g && g.deathN ? `${g.deaths}/${g.deathN} (${Math.round((100 * g.deaths) / g.deathN)}%)` : "—";
  };
  // Median return since T0 with its bootstrap 95% interval (12-dic (c) §2.1), registered engine only.
  const ret = (h: number, flag: boolean) => {
    const hz = s.horizons.find((x) => x.h === h);
    const m = hz?.ready ? hz.synthetic.find((x) => x.synthetic === flag)?.medianReturn : null;
    if (!m || m.median === null) return null;
    return <span className="block text-xs text-mute" data-median={`${h}:${flag ? "syn" : "rest"}`}>median {retPct(m.median)}{m.lo !== null && m.hi !== null ? ` [${retPct(m.lo)}, ${retPct(m.hi)}]` : ""}</span>;
  };
  return (
    <div className="mt-4 overflow-x-auto rounded-2xl border border-line bg-panel p-4" data-synthetic-deaths>
      <p className="font-semibold">Deaths and median return, with and without a synthetic holder base · engine v1 (registered)</p>
      <table className="mt-2 w-full text-sm">
        <thead className="text-left text-xs text-mute"><tr><th className="py-1">Group</th>{HORIZONS.map((h) => <th key={h} className="text-right">{h} d</th>)}</tr></thead>
        <tbody className="num">
          <tr className="border-t border-line"><td className="py-1.5 font-sans">Synthetic holder base (one entity ≥ 20 of the top-40 wallets)</td>{HORIZONS.map((h) => <td key={h} className="text-right align-top">{cell(s, h, true)}{ret(h, true)}</td>)}</tr>
          <tr className="border-t border-line"><td className="py-1.5 font-sans">The rest</td>{HORIZONS.map((h) => <td key={h} className="text-right align-top">{cell(s, h, false)}{ret(h, false)}</td>)}</tr>
          <tr className="border-t border-line text-mute"><td className="py-1.5 font-sans">Product engine v1.2 (exploratory): synthetic / rest</td>{HORIZONS.map((h) => <td key={h} className="text-right">{cell(s12, h, true)} · {cell(s12, h, false)}</td>)}</tr>
        </tbody>
      </table>
      <p className="mt-2 text-xs text-mute">Descriptive. Median return = price at the horizon / price at T0 − 1 (the registered outcome prices), with its bootstrap 95% interval in brackets. The registered tests of H3 (Fisher on deaths, Mann–Whitney on returns) run only at 7 days; nothing at 1, 3 or 5 days is a test result.</p>
    </div>
  );
}

/** Dated note (11 Dec) on the local rehearsal of the publication (Addendum 11-dic (b) §C.3). */
function RehearsalNote() {
  return (
    <p className="mt-2 rounded-xl border border-line bg-panel p-4 text-sm text-mute">
      <b className="text-text">Note (11 Dec 2026).</b> The publication of these results was rehearsed locally, on a copy of the production data, with the
      3-day outcomes placed in the 7-day slot, to check that this page, the home page, the share cards and the API fill themselves correctly. Nothing from
      that rehearsal is published or stored as a result. The registered engine (v1), the five tests and every threshold were frozen before it.
    </p>
  );
}

/** The rank quintiles used until 10 Dec, kept for transparency, and why the table above replaced them. */
function QuintileNote({ s }: { s: StudyT }) {
  const hz = [...s.horizons].reverse().find((h) => h.ready);
  if (!hz) return null;
  const zeros = s.rows.filter((r) => r.group === "cohort" && r.hidden === 0).length;
  return (
    <div className="mt-4 rounded-xl border border-line bg-panel p-4 text-sm text-mute">
      <p className="font-semibold text-text">Note (10 Dec): the equal-size quintiles shown here until 10 Dec</p>
      <p className="mt-1">
        At {hz.h} day{hz.h > 1 ? "s" : ""}, deaths by equal-size quintile were{" "}
        <span className="num">{hz.quintiles.map((q) => `Q${q.quintile} ${q.deaths}/${q.deathN}`).join(" · ")}</span>. {zeros} cohort tokens have no hidden
        concentration, so Q1, Q2 and part of Q3 were all zeros, split by naive top-10 as PREREG.md registered for the H1 Fisher test (&quot;quintiles are
        formed on ranks with ties broken by naive_top10&quot;). That split says nothing about hidden concentration, so the description above keeps ties
        together. The registered H1 Fisher test (H1b) stays exactly as registered; a tie-respecting version is reported next to it as a sensitivity
        analysis.
      </p>
    </div>
  );
}

/** Survival by launchpad (Addendum 12-dic §2.1): descriptive, the published death definition, no test. */
function SurvivalTable({ s, due }: { s: { pads: SurvivalLine[]; all: SurvivalLine }; due: (h: number) => string }) {
  const H = [1, 3, 5, 7];
  const cell = (x: SurvivalLine["byH"][number]) => (x ? `${x.deaths}/${x.known} (${Math.round((100 * x.deaths) / x.known)}%)` : "—");
  const pending = H.filter((h) => !s.all.byH[h]);
  return (
    <section data-survival>
      <h2 className="text-2xl font-semibold">Survival by launchpad</h2>
      <p className="mt-1 text-[15px] text-mute">
        Descriptive, not a registered test. Tokens dead at 1, 3, 5 and 7 days after T0, by launchpad and for the whole cohort (n dead / N with an
        outcome). Death as published: liquidity &lt; $5k, 24 h volume &lt; $1k, price ≤ 10% of T0, or gone from CoinGecko (<a className="underline" href="#death">definition</a>).
        Launchpads with fewer than 20 tokens are not broken down.
        {pending.length > 0 && <> {pending.map((h) => `${h}-day after ${due(h)}`).join("; ")}.</>}
      </p>
      <div className="mt-3 overflow-x-auto rounded-2xl border border-line bg-panel p-4">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-mute"><tr><th className="py-1">Launchpad</th><th className="text-right">N</th>{H.map((h) => <th key={h} className="text-right">Dead at {h} d</th>)}</tr></thead>
          <tbody>
            {s.pads.map((r) => (
              <tr key={r.launchpad} className="num border-t border-line">
                <td className="py-1.5 font-sans">{r.launchpad}</td><td className="text-right">{r.n}</td>
                {r.enough ? H.map((h) => <td key={h} className="text-right">{cell(r.byH[h])}</td>) : <td colSpan={H.length} className="text-right font-sans text-mute">insufficient sample (N &lt; 20)</td>}
              </tr>
            ))}
            <tr className="num border-t-2 border-line font-semibold">
              <td className="py-1.5 font-sans">{s.all.launchpad}</td><td className="text-right">{s.all.n}</td>
              {H.map((h) => <td key={h} className="text-right">{cell(s.all.byH[h])}</td>)}
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}
