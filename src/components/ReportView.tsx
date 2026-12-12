"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Attribution } from "./Attribution";
import { EntityMap } from "./EntityMap";
import { DeepXray, type DeepState } from "./DeepXray";
import { deepLine } from "@/lib/deepLine";
import { HoldersPriceChart } from "./HoldersPriceChart";
import { ShareBar } from "./ShareBar";
import { ago, pct, short, solscanAcc, solscanTx, usd } from "@/lib/format";
import type { Entity, Holder, LinkGroup } from "@/lib/engine/types";
import type { Metrics } from "@/lib/engine/metrics";
import type { SinceScan } from "@/lib/since";

interface ApiReport {
  /** Ranks 41-100 on request (11-dic (e) §2). */
  extend?: { available: boolean; reason?: string; analysed: number; holders: number | null };
  /** Tokens already scanned, linked from the "Funding trace paused" notice (11-dic (e) §5). */
  examples?: { mint: string; symbol: string }[];
  report: {
    mint: string;
    generatedAt: number;
    durationMs: number;
    token: { name: string; symbol: string; imageUrl: string | null; launchpad: string | null; createdAt: number | null };
    market: {
      priceUsd: number | null; fdvUsd: number | null; marketCapUsd: number | null; liquidityUsd: number | null; volume24hUsd: number | null;
      holderCount: number | null; cgTop10Pct: number | null; gtScore: number | null; mintAuthority: string | null; freezeAuthority: string | null;
      topPools: { address: string; name: string; dex: string; liquidityUsd: number | null }[];
    };
    holders: Holder[];
    groups: LinkGroup[];
    coverage: { topHoldersSource: string; topHoldersUpdatedAt: string | null; indexCheck: { address: string; coingecko: number; rpc: number; diffPct: number }[]; indexLagWarning: boolean; fundingMode: string; fundingPaused?: number; notes: string[] };
  };
  entities: Entity[];
  units: { id: string; members: string[]; pct: number; isEntity: boolean }[];
  groupsUsed: LinkGroup[];
  /** Weak links drawn but never merged (12-dic §1.4): a registry wallet in the top holders paid another's first SOL. */
  registryLinks?: LinkGroup[];
  metrics: Metrics;
  summary: { sentences: string[] };
  axis: {
    personWallets: number; linkedWallets: number; linkedShare: number; largestEntityWallets: number; independentAtMost: number; synthetic: boolean;
    coverage: { persons: number; traced: number; fundedByService: number; funderUnknown: number; nonPerson: number; coverage: number };
  };
  operators?: Record<string, { id: string; otherTokens: number }>;
  engine?: "v1" | "v1.1" | "v1.2";
  arrivals?: Record<string, { wallets: number; noDexBuys: number; byTransfer: number; senders: number; senderIsOwnFunder: number }>;
  coverageEngine?: { total: number; found: number; coverage: number; traced: number; unknown: number; service: number; nonPerson: number };
  corroboration?: Record<string, { sameBalance: number; balance: number }>;
  since?: SinceScan | null;
  annotations?: { address: string; label: string; holders: number }[];
  view?: { view: "baseline" | "latest"; baselineAt: number | null; latestAt: number | null };
}

const utc = (t: number) => new Date(t).toISOString().slice(0, 16).replace("T", " ") + " UTC";
const compact = (n: number) => n.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 2 });

const STEP_LABEL: Record<string, string> = {
  market: "Market data",
  holders: "Top holders",
  classify: "Pools, exchanges & programs",
  "index-check": "Index vs chain check",
  funding: "First SOL funders",
  transfers: "Token transfers & trades",
  counterparties: "Sender checks",
  launch: "Launch window",
  engine: "Entities",
  done: "Done",
};

export function ReportView({ mint, initial = null, deep = null }: { mint: string; initial?: ApiReport | null; deep?: DeepState | null }) {
  const [data, setData] = useState<ApiReport | null>(initial);
  const [state, setState] = useState<"loading" | "scanning" | "ready" | "error" | "limited">(initial ? "ready" : "loading");
  const [steps, setSteps] = useState<{ step: string; detail: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [high, setHigh] = useState(false);
  const [np, setNp] = useState(false);
  const [view, setView] = useState<"baseline" | "latest">(initial?.view?.view ?? "baseline");

  const load = useCallback(async (h = high, n = np, v = view) => {
    const r = await fetch(`/api/report/${mint}?high=${h ? 1 : 0}&np=${n ? 1 : 0}&view=${v}`);
    if (r.status === 404) return false;
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `HTTP ${r.status}`);
    setData(await r.json());
    setState("ready");
    return true;
  }, [mint, high, np, view]);

  const scan = useCallback(async (force = false, extend = false) => {
    setState("scanning");
    setSteps([]);
    const r = await fetch("/api/scan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mint, force, extend }) });
    const j = await r.json();
    setView("latest");
    if (j.status === "cached") return void load(high, np, "latest");
    if (j.status === "limited") {
      if (j.generatedAt) return void load(high, np, "latest");
      setError(j.reason);
      return void setState("limited");
    }
    if (!r.ok) {
      setError(j.error || `HTTP ${r.status}`);
      return void setState("error");
    }
    const es = new EventSource(`/api/scan/${mint}`);
    es.onmessage = (ev) => {
      const e = JSON.parse(ev.data) as { step: string; detail: string };
      setSteps((s) => [...s, e]);
      if (e.step === "done") {
        es.close();
        load(high, np, "latest");
      } else if (e.step === "error" || e.step === "none") {
        es.close();
        if (e.step === "none") load().then((ok) => { if (!ok) { setError("Scan did not start"); setState("error"); } });
        else { setError(e.detail); setState("error"); }
      }
    };
    es.onerror = () => {
      es.close();
      setTimeout(() => load().catch(() => {}), 3000);
    };
  }, [mint, load, high, np]);

  useEffect(() => {
    if (initial) return; // server-rendered from the cached report
    let cancelled = false;
    (async () => {
      try {
        const ok = await load();
        if (!ok && !cancelled) await scan();
      } catch (e) {
        if (!cancelled) {
          setError((e as Error).message);
          setState("error");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mint]);

  const setHighAndLoad = (b: boolean) => {
    setHigh(b);
    load(b, np).catch(() => {});
  };
  const setViewAndLoad = (v: "baseline" | "latest") => {
    setView(v);
    load(high, np, v).catch(() => {});
  };
  const setNpAndLoad = (b: boolean) => {
    setNp(b);
    load(high, b).catch(() => {});
  };

  if (state === "loading") return <Skeleton />;
  if (state === "scanning") return <Progress steps={steps} mint={mint} />;
  if (state === "error" || state === "limited" || !data)
    return (
      <div className="rounded-2xl border border-line bg-panel p-8">
        <h1 className="text-xl font-semibold">{state === "limited" ? "Scan limit reached" : "This scan could not finish"}</h1>
        <p className="mt-2 text-mute">{error || "Unknown error."}</p>
        <p className="mt-2 text-sm text-mute">Mint: <span className="num">{mint}</span></p>
        <button onClick={() => scan()} className="mt-4 rounded-lg border border-line px-4 py-2 text-sm hover:border-ray">Try again</button>
      </div>
    );

  return <Loaded data={data} high={high} np={np} setHigh={setHighAndLoad} setNp={setNpAndLoad} rescan={() => scan(true)} extendScan={() => scan(true, true)} deep={deep} setView={setViewAndLoad} />;
}

function Skeleton() {
  return (
    <div className="animate-pulse space-y-4" aria-busy>
      <div className="h-10 w-1/3 rounded bg-panel" />
      <div className="h-48 rounded-2xl bg-panel" />
      <div className="h-64 rounded-2xl bg-panel" />
    </div>
  );
}

type CheckerData = { symbol: string; name: string; holders: number | null; top10Pct: number | null; fdvUsd: number | null; liquidityUsd: number | null };

function Progress({ steps, mint }: { steps: { step: string; detail: string }[]; mint: string }) {
  const order = ["market", "holders", "classify", "index-check", "funding", "transfers", "counterparties", "launch", "engine", "done"];
  // "checker" carries the market numbers, not a step of its own.
  const real = steps.filter((s) => s.step !== "checker");
  const last = new Map<string, string>();
  for (const s of real) last.set(s.step, s.detail);
  const current = real.at(-1)?.step;
  // First-funder tracing (RPC) and transfers and trades (CoinGecko) run at the same time: both stay active until done.
  const running = (k: string) => {
    const m = /(\d+)\/(\d+)/.exec(last.get(k) || "");
    return !!m && Number(m[1]) < Number(m[2]) && !last.has("counterparties") && !last.has("engine");
  };
  let checker: CheckerData | null = null;
  try {
    const c = [...steps].reverse().find((s) => s.step === "checker");
    checker = c ? (JSON.parse(c.detail) as CheckerData) : null;
  } catch {
    checker = null;
  }
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="scanlines rounded-2xl border border-line bg-panel p-8" aria-live="polite">
        <p className="text-sm uppercase tracking-[0.2em] text-ray">Scanning</p>
        <h1 className="mt-2 num text-sm text-mute break-all">{mint}</h1>
        <p className="mt-2 text-sm text-mute">A cold scan reads the 40 largest holders and traces each one on chain. It usually takes 20–90 seconds.</p>
        <ol className="mt-6 space-y-2">
          {order.map((k) => {
            const active = k === current || running(k);
            const done = last.has(k) && !active;
            return (
              <li key={k} className="flex items-center gap-3 text-sm">
                <span className={`h-2.5 w-2.5 rounded-full ${active ? "bg-ray animate-pulse" : done ? "bg-ray-dim" : "bg-line"}`} />
                <span className={active ? "text-text" : done ? "text-mute" : "text-line"}>{STEP_LABEL[k]}</span>
                {active && <span className="num text-xs text-mute">{last.get(k)}</span>}
              </li>
            );
          })}
        </ol>
      </div>
      <div className="rounded-2xl border border-line bg-panel p-6" data-checker-while-scanning>
        <p className="text-sm uppercase tracking-[0.18em] text-mute">What a checker sees</p>
        {checker ? (
          <>
            <p className="mt-2 text-lg font-semibold">{checker.symbol}{checker.name && checker.name.trim().toLowerCase() !== checker.symbol.trim().toLowerCase() ? <span className="ml-2 text-sm font-normal text-mute">{checker.name}</span> : null}</p>
            <div className="mt-3 grid grid-cols-2 gap-6">
              <div><p className="text-xs text-mute">Holders (CoinGecko)</p><p className="num text-3xl">{checker.holders?.toLocaleString("en-US") ?? "not reported"}</p></div>
              <div><p className="text-xs text-mute">Top 10 (CoinGecko)</p><p className="num text-3xl">{checker.top10Pct !== null ? pct(checker.top10Pct) : "not reported"}</p></div>
              <div><p className="text-xs text-mute">FDV</p><p className="num text-2xl">{usd(checker.fdvUsd)}</p></div>
              <div><p className="text-xs text-mute">Liquidity</p><p className="num text-2xl">{usd(checker.liquidityUsd)}</p></div>
            </div>
            <p className="mt-3 text-sm text-mute">Wallet counts. X-Ray is now checking which of the largest wallets are really one owner.</p>
          </>
        ) : (
          <p className="mt-3 text-sm text-mute">Reading market data from CoinGecko…</p>
        )}
        <Attribution className="mt-3" />
      </div>
    </div>
  );
}

function Loaded({ data, high, np, setHigh, setNp, rescan, extendScan, deep, setView }: { data: ApiReport; high: boolean; np: boolean; setHigh: (b: boolean) => void; setNp: (b: boolean) => void; rescan: () => void; extendScan: () => void; deep: DeepState | null; setView: (v: "baseline" | "latest") => void }) {
  const { report: r, metrics: m, entities } = data;
  const byAddr = useMemo(() => new Map(r.holders.map((h) => [h.address, h])), [r.holders]);
  const entityOf = useMemo(() => {
    const map = new Map<string, string>();
    entities.forEach((e) => e.members.forEach((a) => map.set(a, e.id)));
    return map;
  }, [entities]);
  const groupsById = useMemo(() => new Map(data.groupsUsed.map((g) => [g.id, g])), [data.groupsUsed]);

  return (
    <div className="space-y-10">
      {/* header */}
      <section className="flex flex-wrap items-center gap-4">
        {r.token.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={r.token.imageUrl} alt="" width={48} height={48} className="h-12 w-12 rounded-full border border-line" />
        )}
        <div>
          <h1 className="text-3xl font-semibold">{r.token.symbol}{r.token.name.trim().toLowerCase() !== r.token.symbol.trim().toLowerCase() && <span className="ml-2 text-lg font-normal text-mute">{r.token.name}</span>}</h1>
          <p className="num text-xs text-mute break-all">{r.mint}{r.token.launchpad ? ` · ${r.token.launchpad}` : ""}</p>
        </div>
        <div className="ml-auto text-right text-xs text-mute">
          {data.view?.baselineAt && data.view.latestAt && data.view.latestAt !== data.view.baselineAt && (
            <div className="mb-2 inline-flex overflow-hidden rounded-lg border border-line text-sm" role="tablist" aria-label="Which scan">
              {(["baseline", "latest"] as const).map((v) => (
                <button key={v} role="tab" aria-selected={data.view!.view === v} onClick={() => setView(v)}
                  className={`px-3 py-1 ${data.view!.view === v ? "bg-ray/15 text-text" : "text-mute hover:text-text"}`}>
                  {v === "baseline" ? `Baseline (T0) ${utc(data.view!.baselineAt!)}` : `Latest ${utc(data.view!.latestAt!)}`}
                </button>
              ))}
            </div>
          )}
          {data.view?.view === "baseline" && <p>Study baseline scan (cohort frozen 7 Dec 2026 10:53 UTC). A rescan is stored apart and never replaces it.</p>}
          <p data-scan-age>Scanned {utc(r.generatedAt)} in {Math.round(r.durationMs / 1000)} s · <span suppressHydrationWarning>{ago(r.generatedAt)}</span></p>
          <p data-analysed={r.holders.length}>
            {r.holders.length} largest of {r.market.holderCount !== null ? r.market.holderCount.toLocaleString("en-US") : "?"} holders analysed: the linked shares below are a minimum.
          </p>
          <button onClick={rescan} className="mt-1 underline hover:text-text">Rescan</button>
          {data.extend?.available && data.view?.view !== "baseline" && (
            <>
              {" · "}
              <button onClick={extendScan} data-extend className="underline hover:text-text">Trace holders 41–100</button>
            </>
          )}
          {" · "}
          <a href={`/api/report/${r.mint}/csv`} className="underline hover:text-text">Export CSV</a>
        </div>
      </section>

      {r.coverage.fundingMode === "unavailable" && (
        <p role="status" className="rounded-xl border border-hidden/60 bg-hidden/10 p-4 text-[15px]">
          <b>First-funder tracing (S1) is off on this deployment</b>: it needs <span className="num">HELIUS_API_KEY</span>. Wallets funded by one
          distributor cannot be linked here, so the linked share and hidden concentration below are not &quot;no links&quot;. The hosted app
          (<a className="underline" href={`https://holder-xray.up.railway.app/t/${r.mint}`}>holder-xray.up.railway.app</a>) traces them.
        </p>
      )}
      {r.coverage.fundingMode === "paused" && (
        <p role="status" className="rounded-xl border border-hidden/60 bg-hidden/10 p-4 text-[15px]">
          <b>Funding trace paused: daily RPC budget reached.</b> {r.coverage.fundingPaused ?? "Some"} wallets were not traced, so links through
          shared funders cannot be shown for them. This is not &quot;no links&quot;. It resets at 00:00 UTC; rescan after that.
          {!!data.examples?.length && (
            <span data-paused-examples>
              {" "}Tokens already scanned:{" "}
              {data.examples.map((x, i) => (
                <span key={x.mint}>
                  {i > 0 && (i === data.examples!.length - 1 ? " and " : ", ")}
                  <a href={`/t/${x.mint}`} className="underline hover:text-text">{x.symbol}</a>
                </span>
              ))}
              .
            </span>
          )}
        </p>
      )}

      <CheckerVsXray data={data} deep={deep} />

      {!!data.annotations?.length && (
        <p className="rounded-xl border border-line bg-panel p-4 text-[15px] text-mute">
          <b className="text-text">Registry note (inferred, no effect on the result).</b>{" "}
          {data.annotations.map((a, i) => (
            <span key={a.address}>{i ? "; " : ""}<a className="num underline" href={solscanAcc(a.address)} target="_blank" rel="noreferrer">{short(a.address)}</a>: {a.label} ({a.holders} top holder{a.holders === 1 ? "" : "s"} funded or held through it)</span>
          ))}.
        </p>
      )}

      <SinceThisScan data={data} />

      {/* market */}
      <section className="rounded-2xl border border-line bg-panel p-5">
        {data.since?.now && (
          <p className="mb-3 text-sm text-mute">
            Now = CoinGecko snapshot of {utc(data.since.now.at)}; at scan = {utc(r.generatedAt)}.
          </p>
        )}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="Price" value={usd(data.since?.now ? data.since.now.priceUsd : r.market.priceUsd, 6)} sub={data.since?.now ? `at scan ${usd(r.market.priceUsd, 6)}` : `at scan, ${utc(r.generatedAt)}`} />
          <Stat label="FDV" value={usd(data.since?.now ? data.since.now.fdvUsd : r.market.fdvUsd)} sub={data.since?.now ? `at scan ${usd(r.market.fdvUsd)}` : undefined} />
          <Stat label="Liquidity" value={usd(data.since?.now ? data.since.now.liquidityUsd : r.market.liquidityUsd)} sub={data.since?.now ? `at scan ${usd(r.market.liquidityUsd)}` : undefined} />
          <Stat label="Volume 24h" value={usd(data.since?.now ? (data.since.now.volume24hUsd ?? null) : r.market.volume24hUsd)} sub={data.since?.now ? `at scan ${usd(r.market.volume24hUsd)}` : `at scan, ${utc(r.generatedAt)}`} />
          <Stat label="Holders" value={(data.since?.now ? data.since.now.holderCount : r.market.holderCount)?.toLocaleString("en-US") ?? "not reported"} sub={data.since?.now ? `at scan ${r.market.holderCount?.toLocaleString("en-US") ?? "not reported"}` : undefined} />
          <Stat label="CoinGecko top 10" value={pct(r.market.cgTop10Pct)} sub="at scan" hint="CoinGecko's own top-10 figure (all holders, pools included)" />
        </div>
        <Attribution className="mt-4" logo />
      </section>

      {/* hero */}
      <section className="scanlines rounded-3xl border border-line bg-panel p-6 sm:p-10">
        {data.axis.synthetic && (
          <p className="mb-6 text-[15px] text-mute">
            Supply view. On a synthetic holder base the wallet count above is the main finding; these supply figures are secondary.
          </p>
        )}
        <div className={`grid gap-8 md:grid-cols-3 md:items-end ${data.axis.synthetic ? "opacity-90 [&_p.num]:text-3xl" : ""}`}>
          <Big label="Naive top-10" value={pct(m.naiveTop10)} note="The 10 largest wallets, as a wallet list shows them (pools, exchanges and programs excluded)." />
          <Big label="Real top-10" value={pct(m.realTop10)} tone="ray" note="The 10 largest entities after merging wallets linked by on-chain evidence." />
          <Big label="Hidden concentration" value={`${m.hiddenConcentration > 0 ? "≥ +" : "+"}${m.hiddenConcentration.toFixed(1)} pts`} tone="hidden" note="At least this much of the supply is more concentrated than the wallet view suggests. A lower bound: we only see the top holders." />
        </div>
        <div className="mt-8 flex flex-wrap gap-4 text-sm">
          <Toggle on={high} set={setHigh} label="High confidence only" />
          <Toggle on={np} set={setNp} label="Include pools, exchanges & programs" />
          <div className="sm:ml-auto">
            <ShareBar mint={r.mint} symbol={r.token.symbol} naive={m.naiveTop10} real={m.realTop10} hidden={m.hiddenConcentration} />
          </div>
        </div>
        <Attribution className="mt-4" />
      </section>

      {/* summary */}
      <section className="rounded-2xl border border-line bg-panel p-6">
        <h2 className="text-lg font-semibold">In plain words</h2>
        <p className="mt-2 leading-relaxed text-text/90">{data.summary.sentences.join(" ")}</p>
      </section>

      {/* metric cards */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card title="Largest entity" value={m.largestEntity ? `${pct(m.largestEntity.pct)} · ${m.largestEntity.wallets} wallets` : "none linked"} text="The biggest group of linked wallets and the share of supply it holds together." />
        <Card title="Supply in linked wallets" value={`${pct(m.linkedPct)} · ${m.linkedWallets} wallets`} text="Supply held by wallets that belong to a multi-wallet entity." />
        <Card title="Supply in new wallets" value={m.newWalletPct === null ? "not available" : `${pct(m.newWalletPct)} · ${m.newWallets} wallets`} text="Wallets that received their first SOL in the last 7 days." />
        <Card title="Overhang" value={m.overhang === null ? (r.holders.some((h) => h.kind === "person" && h.pnl?.buys) ? "unknown" : "no DEX buys recorded") : `${m.overhang.toFixed(2)}× liquidity`} text={`Value held by holders sitting on ≥ 3× their average entry (CoinGecko PnL), divided by pool liquidity${m.overhangUsd !== null ? ` (${usd(m.overhangUsd)})` : ""}.`} />
        <Card title="Coverage" value={`${data.axis.coverage.traced + data.axis.coverage.fundedByService} / ${data.axis.coverage.persons} person wallets`} text={`First SOL funder found (${(data.axis.coverage.coverage * 100).toFixed(0)}%). ${m.holdersAnalyzed} holders analysed, covering ${pct(m.analyzedPct)} of supply. Wallets we could not trace stay unlinked.`} />
        <Card title="Not people" value={pct(m.nonPersonPct)} text="Pools, exchanges, programs, lockers and burn addresses, kept out of the float." />
      </section>

      <CapTable data={data} />

      <HoldersPriceChart mint={r.mint} />

      {/* entities */}
      <section id="entities">
        <div className="flex items-end justify-between">
          <h2 className="text-2xl font-semibold">Entities</h2>
          <Attribution />
        </div>
        <p className="mt-1 text-sm text-mute">Linked wallets mean probable common control, not identity. Every link shows its evidence.</p>
        {data.groupsUsed.length + (data.registryLinks?.length ?? 0) > 0 && (
          <div className="mt-4">
            <EntityMap holders={r.holders} entities={entities} groups={[...data.groupsUsed, ...(data.registryLinks ?? [])]} />
          </div>
        )}
        {(data.registryLinks?.length ?? 0) > 0 && (
          <div className="mt-3 rounded-xl border border-line bg-panel p-4 text-sm" data-registry-links>
            <p className="text-mute">Drawn, not merged (dashed on the map):</p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {data.registryLinks!.map((g) => (
                <li key={g.id}>
                  {g.evidence.text}{" "}
                  {g.evidence.txs.slice(0, 4).map((t, i) => <a key={`${t}-${i}`} href={solscanTx(t)} target="_blank" rel="noopener" className="num text-mute underline">tx {t.slice(0, 6)}</a>)}
                </li>
              ))}
            </ul>
          </div>
        )}
        {entities.length === 0 ? (
          <p className="mt-4 rounded-xl border border-line bg-panel p-6 text-mute">No linked wallets among the holders we could trace{high ? " at high confidence" : ""}.</p>
        ) : (
          <div className="mt-4 space-y-4">
            {entities.map((e) => (
              <details key={e.id} className="rounded-xl border border-line bg-panel p-4 open:border-ray-dim" open={e.id === "E1"}>
                <summary className="flex cursor-pointer flex-wrap items-center gap-x-6 gap-y-1">
                  <span className="font-semibold text-ray">{e.id}</span>
                  <span className="num">{pct(e.pct, 2)} of supply</span>
                  <span className="text-sm text-mute">{e.members.length} wallets</span>
                  <span className={`rounded px-2 py-0.5 text-xs ${e.confidence === "high" ? "bg-ray/15 text-ray" : "bg-hidden/15 text-hidden"}`}>{e.confidence} confidence</span>
                  <span className="text-sm text-mute">signals {e.signals.join(" + ")}</span>
                  {e.behavior.state !== "unknown" && <span className="text-sm">{e.behavior.state}</span>}
                  {data.operators?.[e.id] && data.operators[e.id].otherTokens > 0 && (
                    <a href={`/operator/${data.operators[e.id].id}`} className="rounded border border-(--color-hidden)/50 px-2 py-0.5 text-xs text-hidden hover:underline">
                      This entity also appears in {data.operators[e.id].otherTokens} other {data.operators[e.id].otherTokens === 1 ? "token" : "tokens"}
                    </a>
                  )}
                </summary>
                <div className="mt-4 grid gap-4 text-sm lg:grid-cols-3">
                  <div className="space-y-1">
                    {data.arrivals?.[e.id] && data.arrivals[e.id].noDexBuys === data.arrivals[e.id].wallets ? (
                      <p>
                        CoinGecko records no DEX buys for any of these {e.members.length} wallets
                        {data.arrivals[e.id].byTransfer > 0 ? `: ${data.arrivals[e.id].byTransfer} received the token by transfer from ${data.arrivals[e.id].senders} ${data.arrivals[e.id].senders === 1 ? "sender" : "different senders"}` : ""}.
                      </p>
                    ) : (<>
                    <p className="text-mute">Economics (CoinGecko PnL)</p>
                    <p>Average entry: <span className="num">{usd(e.economics.avgEntryUsd, 6)}</span>{e.economics.multiple ? ` · ${e.economics.multiple.toFixed(2)}× now` : ""}</p>
                    <p>Unrealized PnL: <span className="num">{usd(e.economics.unrealizedUsd)}</span> · realized <span className="num">{usd(e.economics.realizedUsd)}</span></p>
                    <p>Buys / sells: <span className="num">{e.economics.buys ?? "none recorded"} / {e.economics.sells ?? "none recorded"}</span></p>
                    <p className="text-xs text-mute">PnL known for {(e.economics.pnlCoverage * 100).toFixed(0)}% of its tokens. Behavior: {e.behavior.basis}.</p>
                    </>)}
                    {data.arrivals?.[e.id] && data.arrivals[e.id].noDexBuys > 0 && data.arrivals[e.id].noDexBuys < data.arrivals[e.id].wallets && (
                      <p className="text-xs">
                        {data.arrivals[e.id].noDexBuys} of {data.arrivals[e.id].wallets} wallets: no DEX buys recorded
                        {data.arrivals[e.id].byTransfer > 0 ? `; ${data.arrivals[e.id].byTransfer} received the token by transfer from ${data.arrivals[e.id].senders} different ${data.arrivals[e.id].senders === 1 ? "sender" : "senders"}` : ""}
                        {data.arrivals[e.id].senderIsOwnFunder > 0 ? ` (for ${data.arrivals[e.id].senderIsOwnFunder}, the sender is on the wallet's own SOL funding path)` : ""}.
                      </p>
                    )}
                  </div>
                  <div className="lg:col-span-2 space-y-2">
                    <p className="text-mute">Evidence</p>
                    {e.signals.includes("S1") && ((data.corroboration?.[e.id]?.sameBalance ?? 0) >= 3 || (data.arrivals?.[e.id]?.senderIsOwnFunder ?? 0) > 0) && (
                      <div className="rounded-lg border border-ray-dim bg-panel2 p-3">
                        <p><span className="mr-2 rounded bg-ray/15 px-1.5 py-0.5 text-xs text-ray">Corroborates S1</span>CoinGecko data the link rules do not use:</p>
                        <ul className="mt-1 list-disc pl-5 text-text/90">
                          {(data.corroboration?.[e.id]?.sameBalance ?? 0) >= 3 && (
                            <li>{data.corroboration![e.id].sameBalance} of {e.members.length} wallets held the same balance at scan ({compact(data.corroboration![e.id].balance)} tokens, within ±1%).</li>
                          )}
                          {(data.arrivals?.[e.id]?.senderIsOwnFunder ?? 0) > 0 && (
                            <li>For {data.arrivals![e.id].senderIsOwnFunder} of {e.members.length} wallets, the wallet that sent the token is on the wallet&apos;s own first-SOL path (its funder or relay).</li>
                          )}
                        </ul>
                      </div>
                    )}
                    {e.groups.map((id) => groupsById.get(id)).filter(Boolean).slice(0, 6).map((g) => (
                      <div key={g!.id} className="rounded-lg border border-line bg-panel2 p-3">
                        <p><span className="mr-2 rounded bg-line px-1.5 py-0.5 text-xs">{g!.signal}</span>{g!.evidence.text}</p>
                        <p className="mt-1 flex flex-wrap gap-2 text-xs">
                          {g!.evidence.accounts.slice(0, 3).map((a, i) => <a key={`${a}-${i}`} href={solscanAcc(a)} target="_blank" rel="noopener" className="num text-ray underline">{short(a)}</a>)}
                          {g!.evidence.txs.slice(0, 4).map((t, i) => <a key={`${t}-${i}`} href={solscanTx(t)} target="_blank" rel="noopener" className="num text-mute underline">tx {t.slice(0, 6)}</a>)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  {e.members.slice(0, 40).map((a) => (
                    <a key={a} href={solscanAcc(a)} target="_blank" rel="noopener" className="num rounded border border-line px-1.5 py-0.5 hover:border-ray">{short(a)} {pct(byAddr.get(a)?.pct, 2)}</a>
                  ))}
                  {e.members.length > 40 && <span className="text-mute">+{e.members.length - 40} more (CSV)</span>}
                </div>
              </details>
            ))}
          </div>
        )}
      </section>

      <DeepXray mint={r.mint} initial={deep} />

      {/* holders */}
      <section>
        <div className="flex items-end justify-between">
          <h2 className="text-2xl font-semibold">Holders</h2>
          <Attribution />
        </div>
        <div className="mt-4 overflow-x-auto rounded-xl border border-line">
          <table className="w-full text-sm">
            <thead className="bg-panel2 text-left text-xs text-mute">
              <tr><th className="px-3 py-2">#</th><th className="px-3 py-2">Wallet</th><th className="px-3 py-2 text-right">% supply</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Entity</th><th className="px-3 py-2">First SOL from</th><th className="px-3 py-2 text-right">Avg entry</th><th className="px-3 py-2 text-right">Buys/Sells</th></tr>
            </thead>
            <tbody>
              {r.holders.map((h) => (
                <tr key={h.address} className="border-t border-line">
                  <td className="px-3 py-1.5 num text-mute">{h.rank}</td>
                  <td className="px-3 py-1.5"><a href={solscanAcc(h.address)} target="_blank" rel="noopener" className="num underline decoration-line hover:text-ray">{short(h.address)}</a>{h.source === "rpc" && <span className="ml-1 text-[10px] text-mute">rpc</span>}</td>
                  <td className="px-3 py-1.5 num text-right">{h.pct.toFixed(3)}</td>
                  <td className="px-3 py-1.5 text-xs" title={h.kindReason}>{h.kind === "person" ? "wallet" : h.kind}</td>
                  <td className="px-3 py-1.5 text-ray">{entityOf.get(h.address) || ""}</td>
                  <td className="px-3 py-1.5 text-xs">
                    {h.funding ? (
                      <a href={solscanTx(h.funding.signature)} target="_blank" rel="noopener" className="num underline decoration-line" title={h.funding.rootNote}>
                        {short(h.funding.root)}{h.funding.rootKind === "service" ? " (service)" : ""}
                      </a>
                    ) : (
                      <span className="text-mute" title={h.fundingNote}>{h.kind !== "person" ? "" : h.fundingStatus === "unavailable" ? "not available" : "not found"}</span>
                    )}
                  </td>
                  <td className="px-3 py-1.5 num text-right">{h.pnl?.avgBuyUsd ? usd(h.pnl.avgBuyUsd, 6) : <span className="text-mute">{h.kind !== "person" ? "" : h.source === "coingecko" ? "no DEX buys" : "not covered"}</span>}</td>
                  <td className="px-3 py-1.5 num text-right">{h.pnl && h.pnl.buys ? `${h.pnl.buys}/${h.pnl.sells}` : <span className="text-mute">{h.kind !== "person" ? "" : h.source === "coingecko" ? (h.pnl?.sells ? `no DEX buys / ${h.pnl.sells}` : "no DEX buys") : "not covered"}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* coverage */}
      <section className="rounded-2xl border border-line bg-panel p-6 text-sm">
        <h2 className="text-lg font-semibold">Coverage and limitations</h2>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-mute">
          <li>Holders: {r.coverage.topHoldersSource}. CoinGecko index last updated {r.coverage.topHoldersUpdatedAt ? new Date(r.coverage.topHoldersUpdatedAt).toISOString().slice(0, 16).replace("T", " ") + " UTC" : "unknown"} (beta endpoint).</li>
          <li>
            Index check against Solana RPC:{" "}
            {r.coverage.indexCheck.length ? r.coverage.indexCheck.map((c) => `${short(c.address)} ${c.diffPct >= 0 ? "+" : ""}${c.diffPct.toFixed(2)}%`).join(", ") : "not available"}
            {r.coverage.indexLagWarning ? " — the index looks behind the chain." : "."}
          </li>
          <li>First-funder tracing: {r.coverage.fundingMode === "helius" ? "on (Solana RPC)" : r.coverage.fundingMode === "paused" ? "paused: daily RPC budget reached (untraced wallets are not \"no links\")" : "not available on this deployment"}.</li>
          {r.coverage.notes.map((n, i) => <li key={i}>{n}</li>)}
          <li>Hidden concentration is a lower bound: holders beyond the analysed list, and links we cannot see, are not counted.</li>
        </ul>
        <Attribution className="mt-4" />
      </section>
    </div>
  );
}

function CapTable({ data }: { data: ApiReport }) {
  const hs = data.report.holders;
  const entityPct = data.entities.reduce((s, e) => s + e.pct, 0);
  const inEntity = new Set(data.entities.flatMap((e) => e.members));
  const sum = (f: (h: Holder) => boolean) => hs.filter(f).reduce((s, h) => s + h.pct, 0);
  const now = data.report.generatedAt / 1000;
  const isNew = (h: Holder) => !!h.funding?.ts && h.funding.ts >= now - 7 * 86400;
  const parts = [
    { label: "Linked entities", value: entityPct, color: "#5ef2d6" },
    { label: "Exchanges", value: sum((h) => h.kind === "exchange"), color: "#8b9cff" },
    { label: "Pools (LP)", value: sum((h) => h.kind === "lp"), color: "#3b4a63" },
    { label: "Programs, locks, burn", value: sum((h) => h.kind === "program" || h.kind === "burn" || h.kind === "service"), color: "#56657d" },
    { label: "New wallets (unlinked)", value: sum((h) => h.kind === "person" && !inEntity.has(h.address) && isNew(h)), color: "#ffb547" },
    { label: "Other top holders", value: sum((h) => h.kind === "person" && !inEntity.has(h.address) && !isNew(h)), color: "#c9d3e0" },
  ];
  const analysed = parts.reduce((s, p) => s + p.value, 0);
  const rest = Math.max(0, 100 - analysed);
  return (
    <section className="rounded-2xl border border-line bg-panel p-6">
      <h2 className="text-lg font-semibold">Cap table of the analysed holders</h2>
      <p className="mt-1 text-sm text-mute">Share of total supply. The dark remainder is held outside the analysed list.</p>
      <div className="mt-4 flex h-6 w-full overflow-hidden rounded-full bg-ink" role="img" aria-label="Stacked bar of supply by holder type">
        {parts.map((p) => p.value > 0 && <div key={p.label} style={{ width: `${p.value}%`, background: p.color }} title={`${p.label}: ${p.value.toFixed(2)}%`} />)}
        <div style={{ width: `${rest}%` }} className="bg-panel2" title={`Not analysed: ${rest.toFixed(2)}%`} />
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: p.color }} />{p.label} <span className="num text-mute">{p.value.toFixed(2)}%</span></li>
        ))}
        <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-panel2 border border-line" />Not analysed <span className="num text-mute">{rest.toFixed(2)}%</span></li>
      </ul>
      <Attribution className="mt-4" />
    </section>
  );
}

function Stat({ label, value, hint, sub }: { label: string; value: string; hint?: string; sub?: string }) {
  return (
    <div title={hint}>
      <p className="text-sm text-mute">{label}</p>
      <p className="num text-lg">{value}</p>
      {sub && <p className="num text-xs text-mute">{sub}</p>}
    </div>
  );
}

const chg = (a: number | null, b: number | null) => (a !== null && b !== null && a > 0 ? ((b - a) / a) * 100 : null);
const chgText = (c: number | null) => (c === null ? "" : `${c >= 0 ? "+" : "−"}${Math.abs(c) >= 99.995 && c < 0 ? "100" : Math.abs(c) < 10 ? Math.abs(c).toFixed(1) : Math.abs(c).toFixed(0)}%`);

/** What happened after the scan, from the daily snapshots (no new calls). */
function SinceThisScan({ data }: { data: ApiReport }) {
  const s = data.since;
  if (!s?.now) return null;
  const rows: [string, string, string, number | null][] = [
    ["Price", usd(s.scan.priceUsd, 6), usd(s.now.priceUsd, 6), chg(s.scan.priceUsd, s.now.priceUsd)],
    ["Liquidity", usd(s.scan.liquidityUsd), usd(s.now.liquidityUsd), chg(s.scan.liquidityUsd, s.now.liquidityUsd)],
    ["Holders", s.scan.holderCount?.toLocaleString("en-US") ?? "not reported", s.now.holderCount?.toLocaleString("en-US") ?? "not reported", chg(s.scan.holderCount, s.now.holderCount)],
  ];
  const ents = [...s.entities].sort((a, b) => b.wallets - a.wallets).slice(0, 4);
  return (
    <section className="rounded-2xl border border-line bg-panel p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-semibold">Since this scan</h2>
        <p className="text-sm text-mute">{utc(s.scan.at)} → {utc(s.now.at)}</p>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        {rows.map(([label, a, b, c]) => (
          <div key={label} className="rounded-xl border border-line bg-panel2 p-4">
            <p className="text-sm text-mute">{label}</p>
            <p className="num mt-1 text-base">{a} <span className="text-mute">→</span> <span className="text-lg">{b}</span></p>
            {c !== null && <p className={`num text-sm ${c < -50 ? "text-hidden" : "text-mute"}`}>{chgText(c)}</p>}
          </div>
        ))}
      </div>
      {ents.length > 0 && (
        <ul className="mt-4 space-y-2 text-[15px] leading-relaxed">
          {ents.map((e) => (
            <li key={e.id}>
              <span className="font-semibold text-ray">{e.id}</span> ({e.wallets} wallets):{" "}
              {e.nowAmount === null ? (
                <>held {compact(e.scanAmount)} tokens at scan; current balance known for {e.known} of {e.wallets} wallets.</>
              ) : (
                <>held {compact(e.scanAmount)} tokens at scan and {compact(e.nowAmount)} on {utc(e.nowAt!)}{e.changePct !== null && Math.abs(e.changePct) >= 0.5 ? ` (${chgText(e.changePct)})` : " (no change)"}.</>
              )}{" "}
              <ExitText e={e} />
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-mute">
        Market and holder counts from CoinGecko daily snapshots; entity balances read on-chain once a day (or from CoinGecko top holders). Where the tokens
        went comes from CoinGecko wallet trades and transfers after the scan: a transfer is never counted as a sale.
      </p>
      <Attribution className="mt-2" />
    </section>
  );
}

function ExitText({ e }: { e: SinceScan["entities"][number] }) {
  const x = e.exits;
  if (!x) return e.changePct !== null && e.changePct < -10 ? <span className="text-mute">Where the tokens went has not been classified yet.</span> : null;
  const base = x.soldOnDex + x.toSameEntity + x.toOwnFundingPath + x.toLinkedHolders + x.toOtherWallets + x.unexplained || 1;
  const p = (n: number) => `${((n / base) * 100).toFixed(n / base < 0.1 ? 1 : 0)}%`;
  const parts: string[] = [];
  if (x.soldOnDex > 0) parts.push(`${p(x.soldOnDex)} sold on a DEX${x.toPool > 0 ? ` (${p(x.toPool)} as transfers straight into the token's pool)` : ""}`);
  if (x.toSameEntity > 0) parts.push(`${p(x.toSameEntity)} moved between its own wallets`);
  if (x.toOwnFundingPath > 0) parts.push(`${p(x.toOwnFundingPath)} sent back to wallets on its own funding path`);
  if (x.toLinkedHolders > 0) parts.push(`${p(x.toLinkedHolders)} transferred to other holders funded through the same funders or relays`);
  if (x.toOtherWallets > 0) parts.push(`${p(x.toOtherWallets)} transferred to other wallets`);
  if (x.unexplained > 0) parts.push(`${p(x.unexplained)} not explained by recorded trades or transfers`);
  if (!parts.length) return <span className="text-mute">No sells or outgoing transfers recorded for its wallets after the scan.</span>;
  return <span>Of the tokens that left its wallets after the scan ({compact(base)}): {parts.join("; ")}{x.walletsMoved && x.walletsChecked < x.walletsMoved ? ` (${x.walletsChecked} of the ${x.walletsMoved} wallets whose balance fell could be checked)` : ""}.</span>;
}

function Big({ label, value, note, tone }: { label: string; value: string; note: string; tone?: "ray" | "hidden" }) {
  const c = tone === "ray" ? "text-ray glow" : tone === "hidden" ? "text-hidden glow-hidden" : "text-text";
  return (
    <div>
      <p className="text-sm uppercase tracking-[0.15em] text-mute">{label}</p>
      <p className={`num mt-1 text-5xl font-semibold sm:text-6xl ${c}`}>{value}</p>
      <p className="mt-2 text-sm text-mute">{note}</p>
    </div>
  );
}

function Card({ title, value, text }: { title: string; value: string; text: string }) {
  return (
    <div className="rounded-xl border border-line bg-panel p-4">
      <p className="text-sm text-mute">{title}</p>
      <p className="num mt-1 text-xl">{value}</p>
      <p className="mt-2 text-xs text-mute">{text}</p>
    </div>
  );
}

function Toggle({ on, set, label }: { on: boolean; set: (b: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} onClick={() => set(!on)} className="flex items-center gap-2">
      <span className={`relative h-5 w-9 rounded-full transition ${on ? "bg-ray" : "bg-line"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-ink transition ${on ? "left-4" : "left-0.5"}`} />
      </span>
      {label}
    </button>
  );
}

function CheckerVsXray({ data, deep }: { data: ApiReport; deep: DeepState | null }) {
  const { report: r, metrics: m, axis: a } = data;
  const beyond = deepLine(deep?.result, !!deep?.context?.collapsed);
  const s1Off = r.coverage.fundingMode !== "helius";
  const cg = r.market.cgTop10Pct;
  const checker =
    cg === null
      ? "No top-10 figure is available."
      : cg < 20
        ? `The top 10 wallets hold ${cg.toFixed(1)}%. A holder checker would call this widely distributed.`
        : cg < 50
          ? `The top 10 wallets hold ${cg.toFixed(1)}%. A holder checker would call this moderately concentrated.`
          : `The top 10 wallets hold ${cg.toFixed(1)}%. A holder checker would call this concentrated.`;
  return (
    <section className="grid gap-4 md:grid-cols-2">
      <div className="rounded-2xl border border-line bg-panel p-6">
        <p className="text-sm uppercase tracking-[0.18em] text-mute">What a checker sees</p>
        <div className="mt-3 flex flex-wrap gap-8">
          <div><p className="text-xs text-mute">Top 10 (CoinGecko)</p><p className="num text-3xl">{pct(cg)}</p></div>
          <div><p className="text-xs text-mute">Holders (CoinGecko)</p><p className="num text-3xl">{r.market.holderCount?.toLocaleString("en-US") ?? "not reported"}</p></div>
        </div>
        <p className="mt-3 text-sm text-mute">{checker}</p>
        {cg !== null && Math.abs(cg - m.naiveTop10) >= 0.05 && (
          <p className="mt-2 text-xs text-mute">
            CoinGecko&apos;s top 10 ({pct(cg)}) and the naive top 10 below ({pct(m.naiveTop10)}) differ because CoinGecko counts every address in its own index
            (pools, exchanges and programs included, updated on its own schedule), while the naive top 10 leaves those out and uses the holder list read at scan
            time.
          </p>
        )}
        <Attribution className="mt-3" />
      </div>
      <div className={`rounded-2xl border p-6 ${a.synthetic ? "border-(--color-hidden)/60 bg-hidden/5" : "border-ray-dim bg-panel"}`}>
        <p className="text-sm uppercase tracking-[0.18em] text-ray">What X-Ray sees</p>
        {a.synthetic ? (
          <>
            <p className="num mt-3 text-4xl font-semibold leading-tight text-hidden">
              {a.largestEntityWallets} of {a.personWallets} top wallets: one entity
            </p>
            <div className="mt-3 flex flex-wrap gap-8">
              <div><p className="text-sm text-mute">Linked wallet share (top 40)</p><p className="num text-2xl text-hidden">{(a.linkedShare * 100).toFixed(0)}%</p></div>
              <div><p className="text-sm text-mute">Real top 10</p><p className="num text-2xl text-ray">{pct(m.realTop10)}</p></div>
            </div>
          </>
        ) : (
          <div className="mt-3 flex flex-wrap gap-8">
            <div><p className="text-xs text-mute">Real top 10</p><p className="num text-3xl text-ray">{pct(m.realTop10)}</p></div>
            <div><p className="text-xs text-mute">Linked wallet share (top 40)</p><p className="num text-3xl text-hidden">{s1Off && a.linkedWallets === 0 ? "unknown" : `${(a.linkedShare * 100).toFixed(0)}%`}</p></div>
          </div>
        )}
        {beyond && (
          <p className="mt-3 text-base">
            <span className="text-hidden">{beyond}</span>{" "}
            <a href="#deep" className="text-sm text-mute underline hover:text-ray">estimated from a sample · Deep X-ray</a>
          </p>
        )}
        {s1Off && <p className="mt-3 text-sm text-hidden">First funders were not traced on this scan (S1 off or paused): links through a shared funder are not measured.</p>}
        <p className="mt-3 text-sm text-mute">
          {a.linkedWallets} of the {a.personWallets} largest person wallets belong to groups linked by on-chain evidence, so the top {a.personWallets} wallets are at most{" "}
          {a.independentAtMost} independent {a.independentAtMost === 1 ? "holder" : "holders"}. Linked means probable common control, not identity.
          {a.linkedWallets === 0 && " No link found is not proof of independence: some coordination patterns are outside the rules (see Method)."}
        </p>
        {a.synthetic && (
          <p className="mt-3 rounded-lg border border-(--color-hidden)/50 px-3 py-2 text-sm">
            <span className="font-semibold text-hidden">Synthetic holder base</span> = one entity holds 20 or more of the 40 largest person wallets, so the holder
            count overstates how many independent owners there are.{" "}
            <a href="#entities" className="underline hover:text-ray">See the evidence</a>
            {Object.values(data.operators || {}).filter((o) => o.otherTokens > 0).slice(0, 1).map((o) => (
              <span key={o.id}>
                {" · "}
                <a href={`/operator/${o.id}`} className="underline hover:text-ray">Same probable operator in {o.otherTokens} other {o.otherTokens === 1 ? "token" : "tokens"}</a>
              </span>
            ))}
          </p>
        )}
        <p className="mt-3 text-xs text-mute" data-coverage-line>
          First funder found for {a.coverage.traced + a.coverage.fundedByService} of {a.coverage.persons} person wallets ({(a.coverage.coverage * 100).toFixed(0)}% coverage)
          {data.coverageEngine && (
            <>
              : {data.coverageEngine.traced} funded by a wallet (a link is possible) · {data.coverageEngine.service} funded through an exchange or service (no link possible)
              {data.coverageEngine.nonPerson > 0 && <> · {data.coverageEngine.nonPerson} {data.coverageEngine.nonPerson === 1 ? "is itself" : "are themselves"} in the service registry (treated as {data.coverageEngine.nonPerson === 1 ? "a service" : "services"}, never merged)</>}
              . Funder not found: {data.coverageEngine.unknown}.
            </>
          )}
        </p>
        <p className="mt-1 text-xs text-mute">
          Engine {data.engine ?? "v1"}
          {data.engine && data.engine !== "v1" ? " (product engine: only links with audited precision of 0.9 or more merge wallets; the study's registered tests use v1)" : " (registered for the study)"} ·{" "}
          <a href="/method#engine" className="underline hover:text-text">Method</a>
        </p>
      </div>
    </section>
  );
}
