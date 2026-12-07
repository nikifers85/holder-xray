import Link from "next/link";
import { Attribution } from "@/components/Attribution";
import { getDb } from "@/lib/db";
import { cachedStudy, HORIZONS } from "@/lib/analysis";
import { loadCohortFile } from "@/lib/study";

export const dynamic = "force-dynamic";
export const metadata = { title: "Study — Who really owns Solana's launchpad tokens · Holder X-Ray" };

const f1 = (x: number | null | undefined, suf = "") => (x === null || x === undefined || !Number.isFinite(x) ? "unknown" : `${x.toFixed(1)}${suf}`);
const pctRet = (x: number | null | undefined) => (x === null || x === undefined ? "—" : `${x >= 0 ? "+" : ""}${(x * 100).toFixed(0)}%`);
const pv = (p: number | null | undefined) => (p === null || p === undefined || !Number.isFinite(p) ? "—" : p < 0.001 ? "< 0.001" : p.toFixed(3));

export default function ReportPage() {
  const c = loadCohortFile();
  const d = getDb();
  const days = d.prepare("SELECT day, COUNT(*) AS n FROM snapshots WHERE mint NOT LIKE '%:%' GROUP BY day ORDER BY day").all() as { day: string; n: number }[];
  const s = c ? cachedStudy() : null;
  const t0 = c ? Date.parse(c.t0) : 0;
  const due = (h: number) => new Date(t0 + h * 86400_000 + 3600_000).toISOString().slice(0, 16).replace("T", " ") + " UTC";

  // Histogram of hidden concentration (pts), fixed bins.
  const bins = [0, 0.01, 1, 2, 5, 10, 20, Infinity];
  const binLabel = ["0", "0–1", "1–2", "2–5", "5–10", "10–20", "≥ 20"];
  const hist = binLabel.map((_, i) => (s?.distribution || []).filter((v) => (i === 0 ? v < bins[1] : v >= bins[i] && v < bins[i + 1])).length);
  const maxH = Math.max(1, ...hist);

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

      {!c || !s ? (
        <p className="rounded-xl border border-line bg-panel p-6 text-mute">The cohort has not been frozen yet.</p>
      ) : (
        <>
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
                <div className="mt-3 flex h-40 items-end gap-2">
                  {hist.map((n, i) => (
                    <div key={binLabel[i]} className="flex flex-1 flex-col items-center justify-end gap-1" title={`${binLabel[i]} pts: ${n} tokens`}>
                      <span className="num text-xs text-mute">{n}</span>
                      <div className="w-full rounded-t bg-hidden" style={{ height: `${(n / maxH) * 100}%`, minHeight: n ? 2 : 0 }} />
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
            <h2 className="text-2xl font-semibold">By launchpad</h2>
            <div className="mt-3 overflow-x-auto rounded-2xl border border-line bg-panel p-4">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-mute"><tr><th className="py-1">Launchpad</th><th className="text-right">Scanned / in cohort</th><th className="text-right">Median hidden (pts)</th><th className="text-right">Median linked share</th><th className="text-right">Synthetic holder base</th></tr></thead>
                <tbody>
                  {s.launchpads.map((r) => (
                    <tr key={r.launchpad} className="num border-t border-line">
                      <td className="py-1.5 font-sans">{r.launchpad}</td><td className="text-right">{r.n} / {r.inCohort}</td>
                      {r.enough ? (
                        <>
                          <td className="text-right">+{r.medianHidden!.toFixed(2)}</td>
                          <td className="text-right">{(r.medianLinkedShare! * 100).toFixed(0)}%</td>
                          <td className="text-right">{r.pctSynthetic!.toFixed(0)}%</td>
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
            {!s.horizons.find((h) => h.h === 7)?.ready ? (
              <p className="mt-2 rounded-xl border border-line bg-panel p-4 text-sm text-mute">The tests use the 7-day outcome: available after {due(HORIZONS[HORIZONS.length - 1])}. Nothing is computed early.</p>
            ) : (
              <div className="mt-3 overflow-x-auto rounded-2xl border border-line bg-panel p-4">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-mute"><tr><th className="py-1">Test</th><th className="text-right">N</th><th className="text-right">Statistic</th><th className="text-right">p (one-sided)</th><th className="text-right">p (Holm)</th></tr></thead>
                  <tbody className="num">
                    <tr className="border-t border-line"><td className="py-1.5 font-sans">H1 · Spearman, hidden vs 7-day return (expect negative)</td><td className="text-right">{s.tests.h1Spearman.n}</td><td className="text-right">ρ = {f1(s.tests.h1Spearman.rho)}</td><td className="text-right">{pv(s.tests.h1Spearman.p)}</td><td className="text-right">{pv(s.tests.h1Spearman.pHolm)}</td></tr>
                    <tr className="border-t border-line"><td className="py-1.5 font-sans">H1 · Fisher, deaths Q5 vs Q1</td><td className="text-right">{s.tests.h1Fisher.q5.n} + {s.tests.h1Fisher.q1.n}</td><td className="text-right">{s.tests.h1Fisher.q5.deaths}/{s.tests.h1Fisher.q5.n} vs {s.tests.h1Fisher.q1.deaths}/{s.tests.h1Fisher.q1.n}</td><td className="text-right">{pv(s.tests.h1Fisher.p)}</td><td className="text-right">{pv(s.tests.h1Fisher.pHolm)}</td></tr>
                    <tr className="border-t border-line"><td className="py-1.5 font-sans">H2 · Mann–Whitney, return 48 h→7 d, entity sold ≥ 10% vs not</td><td className="text-right">{s.tests.h2MannWhitney.nA} + {s.tests.h2MannWhitney.nB}</td><td className="text-right">medians {pctRet(s.tests.h2MannWhitney.medianFlagged)} vs {pctRet(s.tests.h2MannWhitney.medianNotFlagged)}</td><td className="text-right">{pv(s.tests.h2MannWhitney.p)}</td><td className="text-right">{pv(s.tests.h2MannWhitney.pHolm)}</td></tr>
                  </tbody>
                </table>
                <p className="mt-2 text-xs text-mute">α = 0.05 after Holm correction across the three tests. A correlation is not a cause.</p>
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

function Card({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-xl border border-line bg-panel p-4">
      <p className="text-sm text-mute">{label}</p>
      <p className="num mt-1 text-xl">{value}</p>
      {note && <p className="mt-1 text-xs text-mute">{note}</p>}
    </div>
  );
}
