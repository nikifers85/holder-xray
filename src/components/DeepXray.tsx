"use client";
import { useCallback, useEffect, useState } from "react";
import { short, solscanAcc } from "@/lib/format";

interface Deep {
  status: "running" | "done" | "error"; error?: string; startedAt: number; finishedAt: number | null; seed: number;
  holdersOnChain: number; tailHolders: number; sampled: number; traced: number; sharedWithTopEntities: number; sharedWithinSample: number;
  estimate: { share: number; lo: number; hi: number; wallets: number; walletsLo: number; walletsHi: number } | null;
  roots: { root: string; sampled: number; topEntity: boolean }[];
}

interface DeepContext { scanAt: number; scanHolders: number | null; scanFdvUsd: number | null; nowAt: number | null; nowHolders: number | null; nowFdvUsd: number | null; collapsed: boolean }
export interface DeepState { eligibility: { ok: boolean; reason?: string; paused?: boolean }; result: Deep | null; precomputed: boolean; context?: DeepContext | null }

export function DeepXray({ mint, initial }: { mint: string; initial?: DeepState | null }) {
  const [res, setRes] = useState<Deep | null>(initial?.result ?? null);
  const [elig, setElig] = useState<{ ok: boolean; reason?: string; paused?: boolean } | null>(initial?.eligibility ?? null);
  const [pre, setPre] = useState<boolean>(initial?.precomputed ?? false);
  const [ctx, setCtx] = useState<DeepContext | null>(initial?.context ?? null);
  const [err, setErr] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    const j = await fetch(`/api/deep/${mint}`).then((r) => r.json());
    setElig(j.eligibility);
    setRes(j.result);
    setPre(!!j.precomputed);
    setCtx(j.context ?? null);
    return j.result as Deep | null;
  }, [mint]);
  useEffect(() => {
    let stop = false;
    let t: ReturnType<typeof setTimeout>;
    const loop = async () => {
      const r = await refresh().catch(() => null);
      if (!stop && r?.status === "running") t = setTimeout(loop, 5000);
    };
    // With server-rendered state, poll only while a run is in progress.
    if (!initial || initial.result?.status === "running") loop();
    return () => { stop = true; clearTimeout(t); };
  }, [refresh, initial]);
  const start = async () => {
    setErr(null);
    const r = await fetch(`/api/deep/${mint}`, { method: "POST" });
    const j = await r.json();
    if (!r.ok && r.status !== 202) return setErr(j.error || `HTTP ${r.status}`);
    setRes(j.result);
    const poll = async () => { const x = await refresh().catch(() => null); if (x?.status === "running") setTimeout(poll, 5000); };
    setTimeout(poll, 3000);
  };
  const pc = (v: number) => `${(v * 100).toFixed(0)}%`;
  const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const num = (x: number | null) => (x === null ? "n/a" : x.toLocaleString("en-US"));
  const usdS = (x: number | null) => (x === null ? "n/a" : x >= 1e6 ? `$${(x / 1e6).toFixed(1)}M` : `$${Math.round(x).toLocaleString("en-US")}`);
  return (
    <section id="deep" className="scroll-mt-20 rounded-2xl border border-line bg-panel p-6">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">Deep X-ray: beyond the top 40</h2>
        <span className="rounded border border-line px-1.5 text-[10px] uppercase tracking-wider text-mute">estimated</span>
      </div>
      <p className="mt-1 text-sm text-mute">
        Reads every holder on chain, traces the first SOL funder of a random sample of the smaller holders, and estimates how many of them share a
        funder with this token&apos;s linked entities or with each other. A sample estimate with a 95% interval, not a measurement; not part of the study.
      </p>
      {!res || res.status === "error" ? (
        <div className="mt-4">
          {pre && !res && <p className="mb-2 text-sm text-mute">Queued: this token is one of the largest synthetic holder bases, so its Deep X-ray is computed in the background.</p>}
          {elig === null ? null : elig.ok ? (
            <button onClick={start} className="rounded-lg border border-ray-dim px-4 py-2 text-sm hover:border-ray">Run Deep X-ray (about 2–5 minutes)</button>
          ) : (
            <p className="text-sm text-mute" data-deep-paused={elig.paused ? "" : undefined}>{elig.paused ? elig.reason : `Not available: ${elig.reason}`}</p>
          )}
          {res?.status === "error" && <p className="mt-2 text-sm text-warn">Last run failed: {res.error}</p>}
          {err && <p className="mt-2 text-sm text-warn">{err}</p>}
        </div>
      ) : res.status === "running" ? (
        <p className="mt-4 animate-pulse text-sm text-ray">Running: reading holders and tracing a sample…</p>
      ) : (
        <div className="mt-4 space-y-3 text-sm">
          {ctx?.collapsed && (
            <p role="note" className="rounded-xl border border-hidden/60 bg-hidden/10 p-3 text-[15px] text-text">
              <b>This token collapsed after the scan.</b> At the scan ({day(ctx.scanAt)}): {num(ctx.scanHolders)} holders, FDV {usdS(ctx.scanFdvUsd)}. When this
              Deep X-ray ran ({day(res.startedAt)}): {res.holdersOnChain.toLocaleString("en-US")} holders on chain{ctx.nowAt ? `; CoinGecko ${day(ctx.nowAt)}: ${num(ctx.nowHolders)} holders, FDV ${usdS(ctx.nowFdvUsd)}` : ""}.
              The figures below describe the wallets still holding on {day(res.startedAt)}, not the holder base that was scanned.
            </p>
          )}
          {res.estimate ? (
            <p className="text-xl">
              {ctx?.collapsed ? `Of the wallets left on ${day(res.startedAt)}: estimated` : "Estimated"} <span className="num text-hidden">{pc(res.estimate.share)}</span> of the {res.tailHolders.toLocaleString("en-US")} smaller holders
              <span className="text-mute"> (95% interval {pc(res.estimate.lo)}–{pc(res.estimate.hi)}, about {res.estimate.walletsLo.toLocaleString("en-US")}–{res.estimate.walletsHi.toLocaleString("en-US")} wallets)</span> share a first funder with a linked entity or with other sampled wallets.
            </p>
          ) : (
            <p className="text-mute">No sampled wallet could be traced; the estimate is unknown.</p>
          )}
          <p className="text-mute">
            {res.holdersOnChain.toLocaleString("en-US")} holders on chain · sample {res.sampled} (seed {res.seed}) · traced {res.traced} · funder shared with a top-40 entity:{" "}
            {res.sharedWithTopEntities} · shared within the sample: {res.sharedWithinSample}. Run {new Date(res.startedAt).toISOString().slice(0, 16).replace("T", " ")} UTC.
          </p>
          {res.roots.length > 0 && (
            <p className="flex flex-wrap gap-2 text-xs">
              <span className="text-mute">Shared funders:</span>
              {res.roots.map((r) => (
                <a key={r.root} href={solscanAcc(r.root)} target="_blank" rel="noopener" className="num underline hover:text-ray">{short(r.root)} ×{r.sampled}{r.topEntity ? " (top-40 entity)" : ""}</a>
              ))}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
