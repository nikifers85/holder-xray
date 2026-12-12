import type { DeathCurve } from "@/lib/verdicts";

// "Share of tokens dead, by days since T0" (Addendum 12-dic (b) §1, (c) §1): registered outcomes only, one line per
// group, a labelled percentage on every point and n/N on hover. Horizons not yet due are left empty with their date.
// No chart library. Lines and grid are an SVG stretched to the plot box (strokes do not scale); every text and point is
// HTML on top of it, so text keeps the page's small size (12–13 px) at any width. Point labels are placed where they
// touch no line, no point and no other label, checked at a phone width and a desktop width.
const COLOR: Record<string, string> = { synthetic: "#ffb547", rest: "#5ef2d6", control: "#9aa7ba" };
const DASH: Record<string, string | undefined> = { synthetic: undefined, rest: undefined, control: "5 4" };
const PLOT_H = 210; // px
const INSET = 38; // px of room left of day 1 and right of day 7, inside the grid, for point labels
const xp = (h: number) => ((h - 1) / 6) * 100; // % of the plot width
const yp = (pct: number) => 100 - pct; // % of the plot height
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

type Box = { x1: number; y1: number; x2: number; y2: number };
const LABEL_H = 15;
const labelW = (t: string) => t.length * 8 + 2; // 13 px semibold tabular digits

function segHitsBox(ax: number, ay: number, bx: number, by: number, r: Box): boolean {
  // Liang–Barsky clip of segment a→b against the box.
  let t0 = 0, t1 = 1;
  const dx = bx - ax, dy = by - ay;
  const edges: [number, number][] = [[-dx, ax - r.x1], [dx, r.x2 - ax], [-dy, ay - r.y1], [dy, r.y2 - ay]];
  for (const [p, q] of edges) {
    if (p === 0) { if (q < 0) return false; continue; }
    const t = q / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return true;
}
const overlap = (a: Box, b: Box) => a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2;

/** Offsets (px from the point) for each label, the first candidate that is clear at every test width. */
export function placeLabels(curve: DeathCurve) {
  const widths = [120, 780]; // width between day 1 and day 7 on a 360 px phone (home page card) and on desktop
  const pts = curve.series.flatMap((s) => s.points.map((p) => ({ key: s.key, h: p.h, pct: p.pct, text: `${Math.round(p.pct)}%` })));
  const placed: { key: string; h: number; dx: number; dy: number; clear: boolean }[] = [];
  const boxesAt: Box[][] = widths.map(() => []);
  for (const h of curve.horizons) {
    const at = pts.filter((p) => p.h === h).sort((a, b) => b.pct - a.pct); // top first
    at.forEach((p, i) => {
      const w = labelW(p.text);
      const top = i === 0, bottom = i === at.length - 1 && at.length > 1;
      const side = h === 7 ? -1 : 1; // keep labels inside the box at the right edge
      const above = { dx: 0, dy: -(LABEL_H / 2 + 8) }, below = { dx: 0, dy: LABEL_H / 2 + 8 };
      const sideUp = { dx: side * (w / 2 + 8), dy: -(LABEL_H / 2 + 4) }, sideDown = { dx: side * (w / 2 + 8), dy: LABEL_H / 2 + 4 };
      const otherUp = { dx: -side * (w / 2 + 8), dy: -(LABEL_H / 2 + 4) }, otherDown = { dx: -side * (w / 2 + 8), dy: LABEL_H / 2 + 4 };
      const beside = { dx: side * (w / 2 + 9), dy: 0 }, besideOther = { dx: -side * (w / 2 + 9), dy: 0 };
      const farUp = { dx: 0, dy: -(LABEL_H / 2 + 22) }, farDown = { dx: 0, dy: LABEL_H / 2 + 22 };
      const cands = top
        ? [above, sideUp, otherUp, beside, besideOther, farUp, sideDown, otherDown, below, farDown]
        : bottom
          ? [below, sideDown, otherDown, beside, besideOther, farDown, sideUp, otherUp, above, farUp]
          : [beside, besideOther, sideUp, sideDown, otherUp, otherDown, above, below, farUp, farDown];
      const clear = (c: { dx: number; dy: number }) =>
        widths.every((W, wi) => {
          const px = (xp(p.h) / 100) * W + c.dx, py = (yp(p.pct) / 100) * PLOT_H + c.dy;
          const b: Box = { x1: px - w / 2 - 1, x2: px + w / 2 + 1, y1: py - LABEL_H / 2 - 1, y2: py + LABEL_H / 2 + 1 };
          if (b.x1 < -INSET + 2 || b.x2 > W + INSET - 2 || b.y1 < -14 || b.y2 > PLOT_H + 2) return false;
          for (const s of curve.series) {
            const ps = s.points.map((q) => [(xp(q.h) / 100) * W, (yp(q.pct) / 100) * PLOT_H] as const);
            for (let k = 1; k < ps.length; k++) if (segHitsBox(ps[k - 1][0], ps[k - 1][1], ps[k][0], ps[k][1], b)) return false;
            for (const [qx, qy] of ps) if (overlap(b, { x1: qx - 7, x2: qx + 7, y1: qy - 7, y2: qy + 7 })) return false;
          }
          return boxesAt[wi].every((o) => !overlap(b, o));
        });
      const found = cands.find(clear);
      const c = found ?? cands[0];
      widths.forEach((W, wi) => {
        const px = (xp(p.h) / 100) * W + c.dx, py = (yp(p.pct) / 100) * PLOT_H + c.dy;
        boxesAt[wi].push({ x1: px - w / 2, x2: px + w / 2, y1: py - LABEL_H / 2, y2: py + LABEL_H / 2 });
      });
      placed.push({ key: p.key, h: p.h, dx: c.dx, dy: c.dy, clear: !!found });
    });
  }
  return placed;
}

export function DeathCurveChart({ curve, className = "" }: { curve: DeathCurve; className?: string }) {
  const placed = placeLabels(curve);
  const off = (key: string, h: number) => placed.find((p) => p.key === key && p.h === h) ?? { dx: 0, dy: -16 };
  const last = curve.horizons[curve.horizons.length - 1];
  const t0 = curve.atT0;
  const groupName = (k: string) => (k === "control" ? "control group" : k === "rest" ? "rest of the cohort" : "synthetic group");
  return (
    <figure className={`rounded-2xl border border-line bg-panel p-3 sm:p-4 ${className}`} data-death-curve>
      <figcaption className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-semibold">Share of tokens dead, by days since T0</span>
        {curve.preliminary && <span className="rounded border border-line px-1.5 py-0.5 text-xs uppercase tracking-wider text-hidden">Preliminary</span>}
      </figcaption>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {curve.series.map((s) => (
          <li key={s.key} className="flex items-center gap-2">
            <svg width="22" height="8" aria-hidden><line x1="1" y1="4" x2="21" y2="4" stroke={COLOR[s.key]} strokeWidth="2.5" strokeDasharray={DASH[s.key]} /></svg>
            <span>{s.label} <span className="num text-mute">n = {s.n}</span></span>
          </li>
        ))}
      </ul>
      <div className="mt-12 pl-9 sm:pl-10 sm:pr-3" role="img" aria-label="Share of tokens dead at 1, 3, 5 and 7 days after T0, by group">
        <div className="relative" style={{ height: PLOT_H }}>
          <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            {[0, 25, 50, 75, 100].map((v) => (
              <line key={v} x1={0} x2={100} y1={yp(v)} y2={yp(v)} stroke="#1e2733" strokeWidth={1} vectorEffect="non-scaling-stroke" />
            ))}
          </svg>
          {[0, 25, 50, 75, 100].map((v) => (
            <span key={v} className="num absolute -translate-y-1/2 text-xs text-mute" style={{ right: "calc(100% + 8px)", top: `${yp(v)}%` }}>{v}%</span>
          ))}
          <div className="absolute inset-y-0" style={{ left: INSET, right: INSET }}>
            <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
              {curve.due.map((d) => (
                <line key={d.h} x1={xp(d.h)} x2={xp(d.h)} y1={0} y2={100} stroke="#2b3646" strokeWidth={1} strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
              ))}
              {curve.series.map((s) =>
                s.points.length > 1 ? (
                  <polyline key={s.key} points={s.points.map((p) => `${xp(p.h)},${yp(p.pct)}`).join(" ")} fill="none" stroke={COLOR[s.key]} strokeWidth={2.5} strokeDasharray={DASH[s.key]} vectorEffect="non-scaling-stroke" />
                ) : null,
              )}
            </svg>
            {curve.due.map((d, i) => (
              // Left of its dashed line, one row per horizon (the last one highest), so two dates never overlap on a phone.
              <span key={d.h} className="absolute -translate-x-full -translate-y-full whitespace-nowrap pr-1 text-xs text-mute" style={{ left: `${xp(d.h)}%`, top: -4 - (curve.due.length - 1 - i) * 15 }}>
                due {day(d.at)}
              </span>
            ))}
            {curve.series.flatMap((s) =>
              s.points.map((p) => {
                const tip = `${s.label}, ${p.h} d: ${p.deaths}/${p.n} dead (${Math.round(p.pct)}%)`;
                const o = off(s.key, p.h);
                return [
                  <span key={`${s.key}-${p.h}-pt`} data-point title={tip} className="absolute h-[11px] w-[11px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[2.5px] bg-ink" style={{ left: `${xp(p.h)}%`, top: `${yp(p.pct)}%`, borderColor: COLOR[s.key] }} />,
                  <span key={`${s.key}-${p.h}-lb`} data-point-label title={tip} className="num absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap text-[13px] font-semibold leading-none" style={{ left: `calc(${xp(p.h)}% + ${o.dx}px)`, top: `calc(${yp(p.pct)}% + ${o.dy}px)`, color: COLOR[s.key] }}>
                    {Math.round(p.pct)}%
                  </span>,
                ];
              }),
            )}
          </div>
        </div>
        <div className="relative mt-2 h-5" style={{ marginLeft: INSET, marginRight: INSET }}>
          {curve.horizons.map((h) => (
            <span key={h} className="num absolute -translate-x-1/2 whitespace-nowrap text-xs text-text" style={{ left: `${xp(h)}%` }}>{h} d</span>
          ))}
        </div>
        <p className="text-right text-xs text-mute">days since T0 (7 Dec 2026 10:53 UTC)</p>
      </div>
      <p className="mt-2 text-xs text-mute" data-death-note>
        Descriptive: the registered outcomes at each horizon, the same numbers as the tables on /report. Death = liquidity &lt; $5k, 24 h volume &lt; $1k,
        price ≤ 10% of T0, or gone from CoinGecko. Hover a point for n/N. Each horizon is an independent snapshot: a token can count as dead at one
        horizon and not at the next
        {curve.drop ? ` (the ${groupName(curve.drop.key)} goes from ${curve.drop.from.deaths}/${curve.drop.from.n} to ${curve.drop.to.deaths}/${curve.drop.to.n} between days ${curve.drop.from.h} and ${curve.drop.to.h})` : ""}.
        {t0 ? ` Already dead by this definition at T0 (liquidity, volume or no price in the frozen T0 data): ${t0.synthetic} of the synthetic group, ${t0.rest} of the rest of the cohort, ${t0.control} of the control group.` : ""}
        {curve.preliminary ? " Preliminary until the 7-day outcome; the registered tests run at 7 days." : ""}
      </p>
    </figure>
  );
}
