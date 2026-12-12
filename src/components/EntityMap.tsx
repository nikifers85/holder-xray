"use client";
import { useMemo, useState } from "react";
import type { Entity, Holder, LinkGroup } from "@/lib/engine/types";
import { pct, short, solscanAcc, solscanTx } from "@/lib/format";

// Interactive map: one circle per holder wallet (area ~ % of supply), one hub per piece of evidence
// (shared funder, shared sender, launch block...), entities laid out as clusters. Clicking a link or a
// hub opens its evidence with Solscan links. Deterministic layout (no physics), so it is stable and fast.

const W = 960;
const H = 560;
const COMPACT_H = 190; // height when there is no entity: hubs on one line, wallets on the row below
const COMPACT_HUB = 45;
const COMPACT_ROW = 140;
// Coordinates are rounded so server and browser trigonometry render identical SVG (hydration).
const round2 = (v: number) => Math.round(v * 100) / 100;
const SIGNAL_COLOR: Record<string, string> = { S1: "#5ef2d6", S2: "#8b9cff", S3: "#ffb547", S4: "#56657d" };

interface Node {
  id: string;
  x: number;
  y: number;
  r: number;
  holder?: Holder;
  group?: LinkGroup;
  entity?: string;
}

export function EntityMap({ holders, entities, groups }: { holders: Holder[]; entities: Entity[]; groups: LinkGroup[] }) {
  const [sel, setSel] = useState<LinkGroup | null>(null);
  const [hover, setHover] = useState<string | null>(null);

  const { nodes, edges, height } = useMemo(() => layout(holders, entities, groups), [holders, entities, groups]);
  if (!entities.length && !groups.length) return null;

  return (
    <div className="rounded-2xl border border-line bg-panel p-4">
      <div className="flex flex-wrap items-center gap-4 text-xs text-mute">
        {Object.entries(SIGNAL_COLOR).map(([k, c]) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className="h-0.5 w-5" style={{ background: c }} />
            {k === "S1" ? "same first funder" : k === "S2" ? "token transfer / sender" : k === "S3" ? "launch block" : "co-movement (weak)"}
          </span>
        ))}
        <span className="ml-auto">Click a hub or link for its evidence.</span>
      </div>
      <svg viewBox={`0 0 ${W} ${height}`} className="mt-2 w-full" role="img" aria-label="Map of linked holder wallets">
        {edges.map((e, i) => (
          <line
            key={i}
            x1={e.a.x} y1={e.a.y} x2={e.b.x} y2={e.b.y}
            stroke={SIGNAL_COLOR[e.g.signal]}
            strokeOpacity={sel && sel.id !== e.g.id ? 0.12 : e.g.confidence === "weak" ? 0.35 : 0.7}
            strokeDasharray={e.g.confidence === "weak" ? "4 4" : undefined}
            strokeWidth={sel?.id === e.g.id ? 2.5 : 1.2}
            className="cursor-pointer"
            onClick={() => setSel(e.g)}
          />
        ))}
        {nodes.map((n) =>
          n.group ? (
            <g key={n.id} className="cursor-pointer" onClick={() => setSel(n.group!)}>
              <rect x={n.x - 7} y={n.y - 7} width={14} height={14} rx={3} fill="#06080c" stroke={SIGNAL_COLOR[n.group.signal]} strokeWidth={2} transform={`rotate(45 ${n.x} ${n.y})`} />
            </g>
          ) : (
            <g key={n.id} onMouseEnter={() => setHover(n.id)} onMouseLeave={() => setHover(null)}>
              <a href={solscanAcc(n.id)} target="_blank" rel="noopener" aria-label={`Wallet ${short(n.id)} on Solscan`}>
                <circle cx={n.x} cy={n.y} r={n.r} fill={n.entity ? "rgba(94,242,214,0.18)" : "rgba(201,211,224,0.08)"} stroke={n.entity ? "#5ef2d6" : "#3b4a63"} strokeWidth={1} />
              </a>
              {hover === n.id && n.holder && (
                <text x={n.x + n.r + 4} y={n.y + 4} fill="#e6edf6" fontSize={12} className="num pointer-events-none">
                  {short(n.id)} · {pct(n.holder.pct, 2)}
                </text>
              )}
            </g>
          ),
        )}
        {entities.slice(0, 12).map((e) => {
          const ms = nodes.filter((n) => n.entity === e.id);
          if (!ms.length) return null;
          const top = Math.min(...ms.map((n) => n.y - n.r));
          const cx = ms.reduce((s, n) => s + n.x, 0) / ms.length;
          return (
            <text key={e.id} x={cx} y={Math.max(14, top - 8)} textAnchor="middle" fill="#5ef2d6" fontSize={13} fontWeight={600}>
              {e.id} · {pct(e.pct, 1)}
            </text>
          );
        })}
      </svg>
      {sel && (
        <div className="mt-3 rounded-lg border border-line bg-panel2 p-3 text-sm">
          <p>
            <span className="mr-2 rounded px-1.5 py-0.5 text-xs" style={{ background: SIGNAL_COLOR[sel.signal], color: "#06080c" }}>{sel.signal}</span>
            <span className="mr-2 text-xs text-mute">{sel.confidence} confidence</span>
            {sel.evidence.text}
          </p>
          <p className="mt-2 flex flex-wrap gap-2 text-xs">
            {sel.evidence.accounts.slice(0, 4).map((a, i) => <a key={`${a}-${i}`} href={solscanAcc(a)} target="_blank" rel="noopener" className="num text-ray underline">{short(a)}</a>)}
            {sel.evidence.txs.slice(0, 8).map((t, i) => <a key={`${t}-${i}`} href={solscanTx(t)} target="_blank" rel="noopener" className="num text-mute underline">tx {t.slice(0, 6)}</a>)}
          </p>
          <button onClick={() => setSel(null)} className="mt-2 text-xs text-mute underline">close</button>
        </div>
      )}
    </div>
  );
}

function layout(holders: Holder[], entities: Entity[], groups: LinkGroup[]) {
  const byAddr = new Map(holders.map((h) => [h.address, h]));
  const entityOf = new Map<string, string>();
  entities.forEach((e) => e.members.forEach((m) => entityOf.set(m, e.id)));
  const radius = (p: number) => Math.max(3, Math.min(28, Math.sqrt(Math.max(p, 0.0001)) * 9));
  const nodes = new Map<string, Node>();

  // Entities: clusters placed on a grid, members on a ring (big ones first).
  const shown = entities.slice(0, 12);
  const cols = Math.min(4, Math.max(1, shown.length));
  const rows = Math.ceil(shown.length / cols) || 1;
  const areaH = H * (shown.length ? 0.78 : 0);
  shown.forEach((e, i) => {
    const cx = ((i % cols) + 0.5) * (W / cols);
    const cy = 40 + (Math.floor(i / cols) + 0.5) * (areaH / rows);
    const n = e.members.length;
    const ring = Math.min((W / cols) * 0.38, (areaH / rows) * 0.36, 18 + n * 3);
    e.members.forEach((m, j) => {
      const a = (j / n) * Math.PI * 2;
      const h = byAddr.get(m);
      nodes.set(m, { id: m, x: round2(cx + Math.cos(a) * ring), y: round2(cy + Math.sin(a) * ring), r: radius(h?.pct ?? 0) * (n > 30 ? 0.6 : 1), holder: h, entity: e.id });
    });
  });
  // Unlinked people in a row at the bottom (only those touched by a weak link, plus the largest).
  const loose = holders.filter((h) => h.kind === "person" && !entityOf.has(h.address));
  const touched = new Set(groups.flatMap((g) => g.members));
  const bottom = loose.filter((h) => touched.has(h.address)).concat(loose.filter((h) => !touched.has(h.address)).slice(0, 10)).slice(0, 24);
  bottom.forEach((h, i) => {
    nodes.set(h.address, { id: h.address, x: 30 + (i + 0.5) * ((W - 60) / Math.max(1, bottom.length)), y: shown.length ? H - 36 : COMPACT_ROW, r: radius(h.pct), holder: h });
  });
  // Evidence hubs at the centroid of their members; edges hub -> member.
  const edges: { a: Node; b: Node; g: LinkGroup }[] = [];
  for (const g of groups) {
    const ms = g.members.map((m) => nodes.get(m)).filter((n): n is Node => !!n);
    if (ms.length < 2) continue;
    if (ms.length === 2 && g.signal !== "S1") {
      edges.push({ a: ms[0], b: ms[1], g });
      continue;
    }
    // Without entities every wallet sits on one row: the hub goes above it, not on top of the circles.
    const hub: Node = { id: g.id, x: ms.reduce((s, n) => s + n.x, 0) / ms.length, y: shown.length ? ms.reduce((s, n) => s + n.y, 0) / ms.length : COMPACT_HUB, r: 7, group: g };
    nodes.set(g.id, hub);
    for (const m of ms) edges.push({ a: hub, b: m, g });
  }
  // No linked entity (e.g. POPCAT): the map is one row of wallets and its weak links, so it is only as tall as that
  // (12-dic (c) §4) instead of the full 560 units.
  return { nodes: [...nodes.values()], edges, height: shown.length ? H : COMPACT_H };
}
