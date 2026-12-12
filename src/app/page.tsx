import Link from "next/link";
import { Search } from "@/components/Search";
import { Attribution } from "@/components/Attribution";
import { studyListing, type ListedReport } from "@/lib/listing";
import { loadCohortFile } from "@/lib/study";
import { operators } from "@/lib/operators";
import { evaluate, loadView } from "@/lib/scan";
import { holderAxis } from "@/lib/payload";
import { entitiesOnTheMove, sinceScan, type EntitySince } from "@/lib/since";
import { baselineReport, cachedExploratory, cachedStudy } from "@/lib/analysis";
import { deadLine, deathCurve, medianReturns, preliminarySentence, summarySentence } from "@/lib/verdicts";
import { DeathCurveChart } from "@/components/DeathCurveChart";
import { DRY_RUN_MARK, STUDY_DRY_RUN } from "@/lib/dryRun";
import { dayRange, fdvUsd, short, usd } from "@/lib/format";
import { bestLiveExample, deepContext, deepResult, stillLiveHistory } from "@/lib/deep";
import { deepRange } from "@/lib/deepLine";
import { HOME_EXAMPLE, homeRanking, type HomeTab } from "@/lib/tracked";
import { finalOutcomeAt } from "@/lib/budget";

export const dynamic = "force-dynamic";

// The live example on the first screen: a real cohort token, read from stored data (no API calls).
const EXAMPLE = HOME_EXAMPLE;

const TABS = [
  { id: "independent", label: "Fewest independent holders" },
  { id: "hidden", label: "Most hidden concentration" },
] as const;

export default async function Home({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: tabIn } = await searchParams;
  const tab = TABS.some((t) => t.id === tabIn) ? tabIn! : "independent";
  // Study figures, lists and rankings: pinned baseline scans of the frozen study tokens only (Addendum 12-dic §1.1);
  // an on-demand scan never enters them. Rankings: cohort only (never the control group), engine v1.2 entities.
  const study = studyListing();
  const rows = study.rows;
  const list = homeRanking(rows, tab as HomeTab);
  const ops = operators().slice(0, 6);
  const symCount = new Map<string, number>();
  for (const r of rows) symCount.set(r.symbol.toUpperCase(), (symCount.get(r.symbol.toUpperCase()) || 0) + 1);
  const cohort = loadCohortFile();
  const cohortRows = rows.filter((r) => r.inCohort);
  const finalAt = finalOutcomeAt();
  const moving = cohort ? entitiesOnTheMove(cohort.cohort.map((c) => c.mint), baselineReport).slice(0, 6) : [];
  return (
    <div className="space-y-14 text-[17px]">
      <section className="scanlines rounded-3xl border border-line bg-panel px-6 py-10 sm:px-12 sm:py-12">
        <p className="text-sm uppercase tracking-[0.2em] text-ray">Holder X-Ray</p>
        <h1 className="mt-3 text-4xl font-semibold leading-tight sm:text-6xl">
          Wallets aren&apos;t <span className="text-ray glow">people</span>.
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-text/85">
          &ldquo;Top 10 holders own X%&rdquo; counts wallets. One hand can spread its position across dozens of them. Holder X-Ray links those wallets
          with on-chain evidence and shows who really holds the supply.
        </p>
        <div className="mt-6 max-w-2xl">
          <Search autoFocus />
        </div>
        <LiveExample />
        <StillLive />
        <StillLiveHistory />
        {cohortRows.length > 0 && <StudyFigure rows={cohortRows} t0={cohort?.t0 ?? null} />}
        {rows.length > 0 && (
          <p className="mt-6 text-sm text-mute">
            {study.cohort + study.control} study tokens scanned ({study.cohort} cohort + {study.control} control) · baseline scans finished {utc(study.finishedAt)}. Linked means probable common control, not identity.
          </p>
        )}
      </section>

      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-2xl font-semibold">Study cohort ranking</h2>
          <Attribution />
        </div>
        <nav className="mt-4 flex flex-wrap gap-2" aria-label="Ranking">
          {TABS.map((t) => (
            <Link
              key={t.id}
              href={t.id === "independent" ? "/" : `/?tab=${t.id}`}
              scroll={false}
              aria-current={tab === t.id ? "page" : undefined}
              className={`rounded-full border px-4 py-1.5 text-[15px] ${tab === t.id ? "border-ray bg-ray/10 text-ray" : "border-line text-text/80 hover:border-ray-dim"}`}
            >
              {t.label}
            </Link>
          ))}
        </nav>
        <p className="mt-3 max-w-3xl text-[15px] text-mute">
          {tab === "hidden"
            ? "Naive top 10 counts wallets; real top 10 counts entities (linked wallets merged). The gap is a lower bound."
            : "Share of the 40 largest person wallets that sit in a linked group (engine v1.2: shared first-SOL funding through relays, one funder creating new wallets within 24 h, or two independent signals; never an exchange or service)."}
        </p>
        {list.length === 0 ? (
          <p role="status" data-empty-study className="mt-6 rounded-xl border border-line bg-panel p-6 text-[15px] text-mute">
            No ranked tokens yet. This copy of the app has no study data: the study runs only in the public app, where its
            jobs scan the 280 study tokens every day. See the ranking and the study at{" "}
            <a className="text-text underline" href="https://holder-xray.up.railway.app/">holder-xray.up.railway.app</a>. Any token
            pasted above is scanned live here.
          </p>
        ) : (
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((r) => <TokenCard key={r.mint} r={r} dup={(symCount.get(r.symbol.toUpperCase()) || 0) > 1} />)}
          </div>
        )}
      </section>

      {moving.length > 0 && (
        <section>
          <div className="flex items-end justify-between">
            <h2 className="text-2xl font-semibold">Entities on the move</h2>
            <Attribution />
          </div>
          <p className="mt-1 text-[15px] text-mute">
            Linked entities whose balance fell by half or more after the study scan, and where the tokens went (CoinGecko wallet trades and transfers;
            a transfer is never counted as a sale).
            {finalAt !== null && (
              <> Since {trackedSinceDay(finalAt)}, balances are read daily only for tokens with a synthetic holder base and the tokens on this page.</>
            )}
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {moving.map((m) => (
              <Link key={`${m.mint}-${m.entity.id}`} href={`/t/${m.mint}`} className="rounded-xl border border-line bg-panel p-4 hover:border-ray-dim">
                <p className="font-semibold">{m.symbol}{sameName(m.symbol, m.name) ? "" : <span className="ml-2 text-sm font-normal text-mute">{m.name}</span>}</p>
                <p className="num mt-1 text-lg text-hidden">{m.entity.wallets} wallets · {pctChange(m.entity.changePct)}</p>
                <p className="mt-1 text-[15px] text-text/85">{exitLine(m.entity)}</p>
                <p className="mt-2 text-sm text-mute">Scan {utc(m.scanAt)} → {utc(m.entity.nowAt)}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {ops.length > 0 && (
        <section>
          <div className="flex items-end justify-between">
            <h2 className="text-2xl font-semibold">Serial operators</h2>
            <Attribution />
          </div>
          <p className="mt-1 text-[15px] text-mute">
            Engine v1.2, exploratory. Tokens whose synthetic holder bases share a funder, relay, token sender or holder wallet that is not an exchange, a
            listed service or a wallet trading many tokens. Probable common control, not identity.
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ops.map((o) => (
              <Link key={o.id} href={`/operator/${o.id}`} className="rounded-2xl border border-line bg-panel p-4 hover:border-ray">
                <p className="text-lg font-semibold">{o.tokens.length} tokens · {o.wallets} wallets</p>
                <p className="mt-1 text-[15px] text-text/80">{[...new Set(o.tokens.map((t) => t.symbol))].slice(0, 8).join(", ")}{o.tokens.length > 8 ? "…" : ""}</p>
                <p className="mt-2 text-sm text-mute">
                  Shared: <span className="num">{short(o.shared[0].address)}</span> ({o.shared[0].roles.join(", ")} in {o.shared[0].tokens.length} tokens)
                  {o.shared.length > 1 ? ` + ${o.shared.length - 1} more` : ""}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function LiveExample() {
  const rep = loadView(EXAMPLE)?.report ?? null;
  if (!rep) return null;
  const ev = evaluate(rep, { highConfidenceOnly: false, includeNonPersons: false, engine: "v1.2" });
  const ax = holderAxis(rep, ev.entities);
  const since = sinceScan(rep, ev.entities);
  const big = [...ev.entities].sort((a, b) => b.members.length - a.members.length)[0];
  const by = new Map(rep.holders.map((h) => [h.address, h]));
  const ts = (big?.members || []).map((m) => by.get(m)?.funding?.ts).filter((x): x is number => !!x).sort((a, b) => a - b);
  const e = since?.entities.find((x) => x.id === big?.id);
  const fs = (big?.members || []).map((m) => by.get(m)?.funding).filter((f): f is NonNullable<typeof f> => !!f);
  const roots = new Set(fs.map((f) => f.hops[f.hops.length - 1]));
  const relayed = fs.filter((f) => f.hops.length > 1).length;
  return (
    <div className="mt-8">
      <p className="text-sm uppercase tracking-[0.18em] text-mute">
        Live example · <Link href={`/t/${rep.mint}`} className="text-text underline hover:text-ray">{rep.token.symbol}</Link>, scanned {utc(rep.generatedAt)}
      </p>
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        <div className="rounded-2xl border border-line bg-panel2 p-5">
          <p className="text-sm uppercase tracking-[0.16em] text-mute">A holder checker</p>
          <p className="num mt-2 text-3xl">{rep.market.holderCount?.toLocaleString("en-US") ?? "—"} holders</p>
          <p className="mt-2 text-[15px] text-text/85">
            Top 10 hold {rep.market.cgTop10Pct !== null ? `${rep.market.cgTop10Pct.toFixed(1)}%` : "an unreported share"} (CoinGecko). FDV {usd(rep.market.fdvUsd)}.
          </p>
        </div>
        <div className="rounded-2xl border border-(--color-hidden)/60 bg-hidden/5 p-5">
          <p className="text-sm uppercase tracking-[0.16em] text-ray">Holder X-Ray</p>
          <p className="num mt-2 text-3xl text-hidden">{ax.largestEntityWallets} of {ax.personWallets} top wallets: one entity</p>
          {ts.length > 1 && (
            <p className="mt-2 text-[15px] text-text/85">
              Each got its first SOL between {new Date(ts[0] * 1000).toISOString().slice(0, 19).replace("T", " ")} and {new Date(ts[ts.length - 1] * 1000).toISOString().slice(11, 19)} UTC{roots.size === 1 ? (relayed === fs.length ? ", through relays of one wallet" : ", from one wallet") : ""}.
            </p>
          )}
        </div>
        <div className="rounded-2xl border border-line bg-panel2 p-5">
          <p className="text-sm uppercase tracking-[0.16em] text-mute">What happened next</p>
          {since?.now ? (
            <>
              <p className="num mt-2 text-3xl">{since.now.holderCount?.toLocaleString("en-US") ?? "—"} holders</p>
              <p className="mt-2 text-[15px] text-text/85">
                Price {usd(since.scan.priceUsd, 4)} → {usd(since.now.priceUsd, 8)} on {utc(since.now.at)}. {e ? exitLine(e) : ""}
              </p>
            </>
          ) : (
            <p className="mt-2 text-[15px] text-mute">The first daily snapshot after the scan has not been taken yet.</p>
          )}
        </div>
      </div>
      <Attribution className="mt-2" />
    </div>
  );
}

/** Second example row: the best synthetic token that is still trading, with its Deep X-ray. */
function StillLive() {
  const mint = bestLiveExample();
  if (!mint || mint === EXAMPLE) return null;
  const rep = loadView(mint)?.report ?? null;
  const dr = deepResult(mint);
  if (!rep || !dr) return null;
  const range = deepRange(dr, !!deepContext(mint, dr)?.collapsed);
  if (!range) return null;
  const ev = evaluate(rep, { highConfidenceOnly: false, includeNonPersons: false, engine: "v1.2" });
  const ax = holderAxis(rep, ev.entities);
  const now = sinceScan(rep, ev.entities)?.now ?? null;
  return (
    <div className="mt-8">
      <p className="text-sm uppercase tracking-[0.18em] text-mute">
        Still live · <Link href={`/t/${rep.mint}`} className="text-text underline hover:text-ray">{rep.token.symbol}</Link>, scanned {utc(rep.generatedAt)}
      </p>
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        <div className="rounded-2xl border border-line bg-panel2 p-5">
          <p className="text-sm uppercase tracking-[0.16em] text-mute">A holder checker</p>
          <p className="num mt-2 text-3xl">{rep.market.holderCount?.toLocaleString("en-US") ?? "—"} holders</p>
          <p className="mt-2 text-[15px] text-text/85">
            Top 10 hold {rep.market.cgTop10Pct !== null ? `${rep.market.cgTop10Pct.toFixed(1)}%` : "an unreported share"} (CoinGecko).
            {now ? ` Still trading: liquidity ${usd(now.liquidityUsd)} on ${utc(now.at)}.` : ""}
          </p>
        </div>
        <div className="rounded-2xl border border-(--color-hidden)/60 bg-hidden/5 p-5">
          <p className="text-sm uppercase tracking-[0.16em] text-ray">Holder X-Ray · top 40</p>
          <p className="num mt-2 text-3xl text-hidden">{ax.largestEntityWallets} of {ax.personWallets} top wallets: one entity</p>
          <p className="mt-2 text-[15px] text-text/85">Linked by shared first funders. Probable common control, not identity.</p>
        </div>
        <div className="rounded-2xl border border-(--color-hidden)/60 bg-hidden/5 p-5">
          <p className="text-sm uppercase tracking-[0.16em] text-ray">Deep X-ray · beyond the top 40</p>
          <p className="num mt-2 text-3xl text-hidden">{range}</p>
          <p className="mt-2 text-[15px] text-text/85">
            of {dr.tailHolders.toLocaleString("en-US")} smaller holders share a first funder (estimated from {dr.traced} traced wallets, 95% interval).
          </p>
        </div>
      </div>
      <Attribution className="mt-2" />
    </div>
  );
}

/**
 * What the "Still live" row showed before (Addendum 11-dic §2.1): the same rule replayed on each day's snapshot.
 * The token on show now is left out; every earlier one is listed with the valuation it had that day and today.
 */
function StillLiveHistory() {
  const current = bestLiveExample();
  const spans = stillLiveHistory();
  const past = spans.filter((s, i) => !(i === spans.length - 1 && s.mint === current));
  if (!past.length) return null;
  return (
    <div className="mt-3 rounded-xl border border-line bg-panel p-4" data-still-live-history>
      <p className="text-sm uppercase tracking-[0.16em] text-mute">Earlier in this row</p>
      <ul className="mt-2 space-y-1.5 text-[15px]">
        {past.map((s) => (
          <li key={`${s.mint}${s.from}`} className="num">
            <Link href={`/t/${s.mint}`} className="font-sans font-semibold underline hover:text-ray">{s.symbol}</Link>{" "}
            <span className="font-sans text-mute">shown as still live {dayRange(s.from, s.to)}, FDV</span> {fdvUsd(s.fdvShown)}{" "}
            <span className="font-sans text-mute">that day</span> → <span className="text-hidden">{fdvUsd(s.fdvNow)}</span>
            <span className="font-sans text-mute"> on {utc(s.nowAt)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm text-mute">Rebuilt from the daily CoinGecko snapshots with the rule that picks the row: a synthetic holder base with a Deep X-ray, not collapsed, most liquidity.</p>
      <Attribution className="mt-1" />
    </div>
  );
}

/** Study figure: how many cohort tokens have how much of their top 40 linked (engine v1.2). */
function StudyFigure({ rows, t0 }: { rows: ListedReport[]; t0: string | null }) {
  const buckets = [
    { label: "none linked", test: (s: number) => s === 0 },
    { label: "1–24%", test: (s: number) => s > 0 && s < 0.25 },
    { label: "25–49%", test: (s: number) => s >= 0.25 && s < 0.5 },
    { label: "50–99%", test: (s: number) => s >= 0.5 && s < 1 },
    { label: "all 40", test: (s: number) => s >= 1 },
  ].map((b) => ({ ...b, n: rows.filter((r) => b.test(r.linkedShare)).length }));
  const max = Math.max(...buckets.map((b) => b.n), 1);
  const synth = rows.filter((r) => r.synthetic).length;
  const final = t0 ? summarySentence(cachedStudy("v1"), cachedExploratory()) : null;
  const prelim = t0 && !final ? preliminarySentence(cachedStudy("v1"), cachedStudy("v1.2")) : null;
  // Median return of the same two groups at the same horizon, appended on the page only (12-dic (c) §2.2; the OG card keeps its text).
  const prelimRet = prelim ? medianReturns(cachedStudy("v1"), prelim.h) : null;
  // First line (Addendum 12-dic §2.2): deaths in the whole cohort at the latest horizon, published definition.
  const dl = t0 ? deadLine(cachedStudy("v1").rows) : null;
  // The registered outcomes as a chart (12-dic (b) §1), under the sentences; same component as /report.
  const cf = t0 ? loadCohortFile() : null;
  const curve = t0 ? deathCurve(cachedStudy("v1"), t0, cf ? [...cf.cohort, ...cf.control] : null) : null;
  return (
    <div className="mt-8 rounded-2xl border border-line bg-panel2 p-3 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        {dl ? (
          <p className="text-lg font-semibold" data-study-line="dead">
            The study: <span className="text-hidden">{dl.deaths} of {dl.n}</span> new launchpad tokens were{" "}
            <Link href="/report#death" className="underline decoration-dotted hover:text-ray">dead</Link> after {dl.h} day{dl.h > 1 ? "s" : ""} ({dl.pct}%)
          </p>
        ) : (
          <p className="text-lg font-semibold">The study</p>
        )}
        <Link href="/report" className="text-[15px] text-ray underline">Live report</Link>
      </div>
      {final && (
        <p className="mt-3 rounded-lg border border-(--color-hidden)/50 px-3 py-2 text-[15px]">
          {final} <Link href="/report#results" className="underline hover:text-ray">Results</Link>
        </p>
      )}
      {prelim && (
        <p className="mt-3 rounded-lg border border-(--color-hidden)/50 px-3 py-2 text-[15px]" data-study-line="preliminary">
          <span className="mr-2 rounded border border-line px-1.5 py-0.5 text-xs uppercase tracking-wider text-hidden">Preliminary · {prelim.h}-day</span>
          {STUDY_DRY_RUN && <b className="mr-2 text-warn">{DRY_RUN_MARK}</b>}
          {prelim.before}<Link href="/report#death" className="underline decoration-dotted hover:text-ray">dead</Link>{prelim.after}{" "}
          {prelimRet && <span data-median-return>{prelimRet.text} </span>}
          <Link href="/report" className="underline hover:text-ray">Report</Link>
        </p>
      )}
      {curve && curve.series.some((x) => x.points.length) && <DeathCurveChart curve={curve} className="mt-4 bg-panel2" />}
      <p className="mt-4 font-semibold">
        <span className="text-hidden">{synth} of {rows.length}</span> have a synthetic holder base
      </p>
      <p className="mt-1 text-[15px] text-mute">
        Tokens by share of their 40 largest person wallets that are linked (engine v1.2; cohort frozen {t0 ? t0.slice(0, 16).replace("T", " ") + " UTC" : ""}).
        Synthetic = one entity holds 20 or more of the 40.
      </p>
      <div className="mt-4 space-y-1.5" role="table" aria-label="Tokens by linked wallet share">
        {buckets.map((b) => (
          <div key={b.label} role="row" className="grid grid-cols-[6.5rem_1fr_3rem] items-center gap-3 text-[15px]">
            <span role="cell" className="text-text/85">{b.label}</span>
            <span role="cell" className="h-5 rounded-r-[4px] bg-ray/70" style={{ width: `${Math.max(1, (b.n / max) * 100)}%` }} title={`${b.n} tokens`} />
            <span role="cell" className="num text-right">{b.n}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const pctChange = (c: number | null) => (c === null ? "" : c <= -99.995 ? "−100%" : `${c >= 0 ? "+" : "−"}${Math.abs(c).toFixed(0)}%`);

function exitLine(e: EntitySince): string {
  const x = e.exits;
  if (!x) return "Where the tokens went is not classified yet.";
  const tot = x.soldOnDex + x.toSameEntity + x.toOwnFundingPath + x.toLinkedHolders + x.toOtherWallets + x.unexplained;
  if (!tot) return "No sells or outgoing transfers recorded after the scan.";
  const p = (n: number) => `${Math.round((n / tot) * 100)}%`;
  const parts: string[] = [];
  if (x.soldOnDex) parts.push(`${p(x.soldOnDex)} sold on a DEX`);
  if (x.toLinkedHolders + x.toOwnFundingPath + x.toSameEntity) parts.push(`${p(x.toLinkedHolders + x.toOwnFundingPath + x.toSameEntity)} transferred to wallets on the same funding paths`);
  if (x.toOtherWallets) parts.push(`${p(x.toOtherWallets)} transferred to other wallets`);
  if (x.unexplained) parts.push(`${p(x.unexplained)} not explained by recorded trades or transfers`);
  return `Its wallets: ${parts.join(", ")}.`;
}

/** "14 Dec 2026" (UTC): the day the final outcome was stored, from when the daily balance read is narrowed. */
function trackedSinceDay(ms: number) {
  return new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

function utc(ms: number | null) {
  return ms ? new Date(ms).toISOString().slice(0, 16).replace("T", " ") + " UTC" : "—";
}

function TokenCard({ r, dup }: { r: ListedReport; dup: boolean }) {
  return (
    <Link href={`/t/${r.mint}`} className="rounded-xl border border-line bg-panel p-4 hover:border-ray-dim">
      <div className="flex items-baseline gap-2">
        <span className="text-lg font-semibold">{r.symbol}</span>
        {!sameName(r.symbol, r.name) && <span className="truncate text-sm text-mute">{r.name}</span>}
        {r.synthetic && <span className="ml-auto shrink-0 rounded border border-line px-1.5 text-xs uppercase tracking-wider text-hidden" title="Synthetic: one entity holds 20 or more of the 40 largest person wallets">synthetic</span>}
      </div>
      <p className={`num mt-0.5 text-xs ${dup ? "text-text/85" : "text-mute"}`}>
        {r.mint.slice(0, 6)}…{r.mint.slice(-4)}
      </p>
      <div className="mt-3 flex items-end gap-4 num">
        <div><div className="text-sm text-mute">naive</div><div className="text-lg">{r.naive.toFixed(1)}%</div></div>
        <div className="text-mute">→</div>
        <div><div className="text-sm text-mute">real</div><div className="text-lg text-ray">{r.real.toFixed(1)}%</div></div>
        <div className="ml-auto text-right"><div className="text-sm text-mute">linked</div><div className="text-lg text-hidden">{(r.strongLinkedShare * 100).toFixed(0)}%</div></div>
      </div>
      <p className="mt-2 text-sm text-mute">Scanned {utc(r.generatedAt)} · hidden +{r.hidden.toFixed(1)} pts</p>
    </Link>
  );
}
