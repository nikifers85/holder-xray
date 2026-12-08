import Link from "next/link";
import { Attribution } from "@/components/Attribution";
import { getDb } from "@/lib/db";
import { cachedStudy, HORIZONS } from "@/lib/analysis";
import { loadCohortFile } from "@/lib/study";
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
  const t0 = c ? Date.parse(c.t0) : 0;
  const due = (h: number) => new Date(t0 + h * 86400_000 + 3600_000).toISOString().slice(0, 16).replace("T", " ") + " UTC";

  // Histogram of hidden concentration (pts), fixed bins.
  const bins = [0, 0.01, 1, 2, 5, 10, 20, Infinity];
  const binLabel = ["< 0.01", "0.01–1", "1–2", "2–5", "5–10", "10–20", "≥ 20"];
  const hist = binLabel.map((_, i) => (s?.distribution || []).filter((v) => (i === 0 ? v < bins[1] : v >= bins[i] && v < bins[i + 1])).length);
  const maxH = Math.max(1, ...hist);
  const pad11 = (p: string) => s11?.launchpads.find((x) => x.launchpad === p) ?? null;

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

      {!c || !s || !s11 ? (
        <p className="rounded-xl border border-line bg-panel p-6 text-mute">The cohort has not been frozen yet.</p>
      ) : (
        <>
          {s.n.scanned > 0 && (
            <section className="rounded-2xl border border-line bg-panel p-6">
              <p className="text-sm uppercase tracking-[0.18em] text-hidden">Headline so far · exposure only, no outcomes</p>
              <p className="mt-2 text-2xl font-semibold leading-snug">
                In {s11.headline.synthetic} of {s11.n.scanned} scanned tokens, one entity controls 20 or more of the 40 largest holder wallets.
              </p>
              <p className="mt-2 text-sm text-mute">
                Engine v1.1. The registered engine (v1) gives {s.headline.synthetic} of {s.n.scanned}. Median linked wallet share:{" "}
                {s11.headline.medianLinkedShare === null ? "unknown" : `${(s11.headline.medianLinkedShare * 100).toFixed(0)}%`} of the top-40 person wallets (v1:{" "}
                {s.headline.medianLinkedShare === null ? "unknown" : `${(s.headline.medianLinkedShare * 100).toFixed(0)}%`}).
              </p>
              <p className="mt-3 rounded-lg border border-(--color-hidden)/50 px-3 py-2 text-sm">
                Precision check (manual sample of 30 links per type, engine v1.1): same first funder through relays 30/30; one funder creating new
                wallets within 24 h 30/30; direct token transfer between holders 21/30; common token sender 18/30; launch-block buyers 2/30. In v1,
                78% of first-funder links were corroborated, including links made through exchange wallets. The registered tests stay on v1; v1.1 is
                published next to it as robustness.{" "}
                <a className="underline" href="https://github.com/nikifers85/holder-xray/blob/main/docs/AUDIT-v1.1.md">Audit v1.1</a>
              </p>
            </section>
          )}

          <section className="grid gap-4 sm:grid-cols-3">
            <Card label="Cohort frozen (T0)" value={`${c.t0.slice(0, 16).replace("T", " ")} UTC`} />
            <Card label="Tokens" value={`${c.cohort.length} + ${c.control.length} control`} />
            <Card label="Baseline entity scans (cohort)" value={`${s.n.scanned} / ${s.n.cohort}`} />
          </section>

          <section>
            <h2 className="text-2xl font-semibold">Hidden concentration at T0</h2>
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
            <h2 className="text-2xl font-semibold">Synthetic holder bases, coverage and families</h2>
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
            <h2 className="text-2xl font-semibold">Engine v1 (registered) and v1.1 side by side</h2>
            <p className="mt-1 text-sm text-mute">
              v1.1 (8 Dec): exchanges and high-volume services never link wallets, direct funding links only new wallets funded within 24 h, wallets
              in the top 40 of many tokens never connect tokens. Same stored evidence, no new data. <Link className="underline" href="/method#engine">Method</Link>
            </p>
            <div className="mt-3 overflow-x-auto rounded-2xl border border-line bg-panel p-4">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-mute"><tr><th className="py-1">Measure (exposure at T0)</th><th className="text-right">v1 (registered)</th><th className="text-right">v1.1</th></tr></thead>
                <tbody>
                  {[
                    ["Synthetic holder bases, cohort", `${s.headline.synthetic} / ${s.n.scanned}`, `${s11.headline.synthetic} / ${s11.n.scanned}`],
                    ["Median linked wallet share, cohort", sh(s.headline.medianLinkedShare), sh(s11.headline.medianLinkedShare)],
                    ["Median hidden concentration, cohort (pts)", f2(s.headline.medianHidden.median), f2(s11.headline.medianHidden.median)],
                    ["Synthetic holder bases, control group", ctl(s.rows), ctl(s11.rows)],
                    ["Median linked wallet share, control group", sh(ctlShare(s.rows)), sh(ctlShare(s11.rows))],
                  ].map(([k, a, b]) => (
                    <tr key={k} className="num border-t border-line"><td className="py-1.5 font-sans">{k}</td><td className="text-right">{a}</td><td className="text-right">{b}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <h2 className="text-2xl font-semibold">By launchpad</h2>
            <div className="mt-3 overflow-x-auto rounded-2xl border border-line bg-panel p-4">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-mute"><tr><th className="py-1">Launchpad</th><th className="text-right">Scanned / in cohort</th><th className="text-right">Median hidden (pts)</th><th className="text-right">Median linked share v1 / v1.1</th><th className="text-right">Synthetic holder base v1 / v1.1</th></tr></thead>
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

          <section>
            <h2 className="text-2xl font-semibold">What happened next, by quintile of hidden concentration</h2>
            <p className="mt-1 text-sm text-mute">Return = CoinGecko hourly close at T0 + h over the close at T0. Death = liquidity &lt; $5k, 24 h volume &lt; $1k, price ≤ 10% of T0, or gone from CoinGecko. Q5 = most hidden concentration.</p>
            <div className="mt-3 space-y-4">
              {s.horizons.map((hz) => (
                <div key={hz.h} className="overflow-x-auto rounded-2xl border border-line bg-panel p-4">
                  <p className="font-semibold">{hz.h} day{hz.h > 1 ? "s" : ""}{hz.h === 7 ? " (primary)" : ""}</p>
                  {!hz.ready ? (
                    <p className="mt-1 text-sm text-mute">Available after {due(hz.h)}.</p>
                  ) : (
                    <table className="mt-2 w-full text-sm">
                      <thead className="text-left text-xs text-mute"><tr><th className="py-1">Group</th><th className="text-right">N</th><th className="text-right">Hidden range (pts)</th><th className="text-right">Median return [95% CI]</th><th className="text-right">Deaths</th></tr></thead>
                      <tbody>
                        {hz.quintiles.map((q) => (
                          <tr key={q.quintile} className="num border-t border-line">
                            <td className="py-1.5 font-sans">Q{q.quintile}</td><td className="text-right">{q.n}</td>
                            <td className="text-right">{q.hiddenRange ? `${q.hiddenRange[0].toFixed(2)}–${q.hiddenRange[1].toFixed(2)}` : "—"}</td>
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
                </div>
              ))}
            </div>
          </section>

          <section>
            <h2 className="text-2xl font-semibold">Pre-registered tests</h2>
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
                <p className="text-xs text-mute">α = 0.05 after Holm correction: H1–H2 (three tests) and H3 (two tests) are separate families. Confirmatory tests use engine v1 (commit {s.engine.commit}). A correlation is not a cause.</p>
              </div>
            )}
          </section>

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
