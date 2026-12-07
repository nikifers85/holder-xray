"use client";
import { useEffect, useState } from "react";
import { Attribution } from "./Attribution";

// Two stacked small charts on one shared time axis (no dual y-axis): holder count and price.
// A shared crosshair shows both values at the hovered time. A data table is available below.

type Series = [number, number][];
const W = 960;
const PH = 130;
const PAD = { l: 64, r: 16, t: 10, b: 6 };
const GAP = 30;
const TOTAL = PH * 2 + GAP;

export function HoldersPriceChart({ mint }: { mint: string }) {
  const [data, setData] = useState<{ holders: Series | null; price: Series | null } | null>(null);
  const [err, setErr] = useState(false);
  const [hx, setHx] = useState<number | null>(null);
  const [table, setTable] = useState(false);

  useEffect(() => {
    let off = false;
    fetch(`/api/chart/${mint}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => !off && setData(d))
      .catch(() => !off && setErr(true));
    return () => {
      off = true;
    };
  }, [mint]);

  if (err) return <p className="rounded-xl border border-line bg-panel p-4 text-sm text-mute">Holder and price history: unknown (CoinGecko did not return it).</p>;
  if (!data) return <div className="h-[330px] animate-pulse rounded-xl border border-line bg-panel" aria-label="Loading chart" />;
  const hs = data.holders || [];
  const ps = data.price || [];
  if (hs.length < 2 && ps.length < 2) return <p className="rounded-xl border border-line bg-panel p-4 text-sm text-mute">Holder and price history: unknown (no series available yet).</p>;

  const all = [...hs, ...ps].map((d) => d[0]);
  const t0 = Math.min(...all);
  const t1 = Math.max(...all);
  const x = (t: number) => PAD.l + ((t - t0) / Math.max(1, t1 - t0)) * (W - PAD.l - PAD.r);
  const tAt = (px: number) => t0 + ((px - PAD.l) / (W - PAD.l - PAD.r)) * (t1 - t0);
  const nearest = (s: Series, t: number) => (s.length ? s.reduce((b, d) => (Math.abs(d[0] - t) < Math.abs(b[0] - t) ? d : b)) : null);
  const ht = hx === null ? null : tAt(hx);

  const panels = [
    { key: "holders", label: "Holders", s: hs, fmt: (v: number) => Math.round(v).toLocaleString("en-US"), color: "#5ef2d6" },
    { key: "price", label: "Price (USD)", s: ps, fmt: fmtPrice, color: "#c9d3e0" },
  ];

  return (
    <div className="rounded-2xl border border-line bg-panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Holders and price, same time axis</h3>
        <button onClick={() => setTable(!table)} className="text-xs text-mute underline">{table ? "hide table" : "show as table"}</button>
      </div>
      <svg
        viewBox={`0 0 ${W} ${TOTAL + 24}`}
        className="mt-2 w-full touch-none"
        role="img"
        aria-label="Holder count and price over time"
        onPointerMove={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          setHx(px >= PAD.l && px <= W - PAD.r ? px : null);
        }}
        onPointerLeave={() => setHx(null)}
      >
        {panels.map((p, i) => {
          const top = i * (PH + GAP);
          if (p.s.length < 2)
            return (
              <text key={p.key} x={PAD.l} y={top + PH / 2} fill="#7d8aa0" fontSize={12}>
                {p.label}: unknown
              </text>
            );
          const vs = p.s.map((d) => d[1]);
          let lo = Math.min(...vs);
          let hi = Math.max(...vs);
          if (hi === lo) {
            hi += 1;
            lo -= 1;
          }
          const y = (v: number) => top + PAD.t + (1 - (v - lo) / (hi - lo)) * (PH - PAD.t - PAD.b);
          const path = p.s.map((d, j) => `${j ? "L" : "M"}${x(d[0]).toFixed(1)},${y(d[1]).toFixed(1)}`).join("");
          const near = ht === null ? null : nearest(p.s, ht);
          return (
            <g key={p.key}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(hi)} y2={y(hi)} stroke="#1c2433" />
              <line x1={PAD.l} x2={W - PAD.r} y1={y(lo)} y2={y(lo)} stroke="#1c2433" />
              <text x={PAD.l - 6} y={y(hi) + 4} textAnchor="end" fill="#7d8aa0" fontSize={11} className="num">{p.fmt(hi)}</text>
              <text x={PAD.l - 6} y={y(lo) + 4} textAnchor="end" fill="#7d8aa0" fontSize={11} className="num">{p.fmt(lo)}</text>
              <text x={PAD.l + 4} y={top + PAD.t + 12} fill="#c9d3e0" fontSize={12} fontWeight={600}>{p.label}</text>
              <path d={path} fill="none" stroke={p.color} strokeWidth={2} strokeLinejoin="round" />
              {p.s.length <= 40 && p.s.map((d) => <circle key={d[0]} cx={x(d[0])} cy={y(d[1])} r={2.5} fill={p.color} />)}
              {near && (
                <>
                  <circle cx={x(near[0])} cy={y(near[1])} r={4} fill={p.color} stroke="#0b0f16" strokeWidth={2} />
                  <text x={Math.min(x(near[0]) + 8, W - 140)} y={y(near[1]) - 8} fill="#e6edf6" fontSize={12} className="num">{p.fmt(near[1])}</text>
                </>
              )}
            </g>
          );
        })}
        {hx !== null && <line x1={hx} x2={hx} y1={0} y2={TOTAL} stroke="#56657d" strokeDasharray="3 3" />}
        <text x={PAD.l} y={TOTAL + 18} fill="#7d8aa0" fontSize={11}>{fmtDate(t0)}</text>
        <text x={W - PAD.r} y={TOTAL + 18} textAnchor="end" fill="#7d8aa0" fontSize={11}>{fmtDate(t1)}</text>
        {ht !== null && <text x={hx!} y={TOTAL + 18} textAnchor="middle" fill="#e6edf6" fontSize={11}>{fmtDate(ht, true)}</text>}
      </svg>
      {table && (
        <div className="mt-3 max-h-64 overflow-auto text-xs">
          <table className="num w-full">
            <thead className="text-mute"><tr><th className="text-left">Time (UTC)</th><th className="text-right">Holders</th></tr></thead>
            <tbody>{hs.map((d) => <tr key={`h${d[0]}`}><td>{new Date(d[0]).toISOString().slice(0, 16).replace("T", " ")}</td><td className="text-right">{d[1].toLocaleString("en-US")}</td></tr>)}</tbody>
          </table>
          <table className="num mt-3 w-full">
            <thead className="text-mute"><tr><th className="text-left">Time (UTC)</th><th className="text-right">Close (USD)</th></tr></thead>
            <tbody>{ps.map((d) => <tr key={`p${d[0]}`}><td>{new Date(d[0]).toISOString().slice(0, 16).replace("T", " ")}</td><td className="text-right">{fmtPrice(d[1])}</td></tr>)}</tbody>
          </table>
        </div>
      )}
      <Attribution className="mt-2" />
    </div>
  );
}

function fmtPrice(v: number) {
  if (v >= 1) return `$${v.toFixed(2)}`;
  return `$${v.toPrecision(3)}`;
}
function fmtDate(t: number, time = false) {
  const d = new Date(t);
  const s = d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return time ? `${s} ${d.toISOString().slice(11, 16)} UTC` : s;
}
