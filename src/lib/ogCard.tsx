import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ReactElement, ReactNode } from "react";
import { evaluate, type Report } from "./scan";
import { holderAxis } from "./payload";
import { sinceScan } from "./since";
import { DRY_RUN_MARK, STUDY_DRY_RUN } from "./dryRun";

// Shared 1200x630 card frame for the Open Graph images (token page, home, /report).
/** Font size for the study sentence on a card: smaller as it grows, so 5 significant tests still fit (11-dic dry run). */
export const ogSentenceSize = (text: string | null | undefined) => (!text ? 28 : text.length > 330 ? 21 : text.length > 250 ? 24 : 28);

export const OG_SIZE = { width: 1200, height: 630 };
export const C = { bg: "#06080c", text: "#e6edf6", mute: "#a3afc2", ray: "#5ef2d6", hidden: "#ffb547", line: "#1c2636", panel: "#0c1118" };

export async function ogFrame(body: ReactNode, footLeft = ""): Promise<ReactElement> {
  const logo = `data:image/png;base64,${await readFile(join(process.cwd(), "public", "coingecko-logo-dark.png"), "base64")}`;
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: C.bg, color: C.text, padding: 56, fontFamily: "sans-serif" }}>
      <div style={{ display: "flex", alignItems: "center", fontSize: 28, color: C.ray }}>
        <div style={{ width: 18, height: 18, borderRadius: 9, background: C.ray, marginRight: 14 }} />
        Holder X-Ray · wallets aren&apos;t people
        {STUDY_DRY_RUN && <div style={{ display: "flex", marginLeft: "auto", padding: "6px 16px", background: "#ff6b6b", color: "#06080c", fontWeight: 700, fontSize: 26, borderRadius: 8 }}>{DRY_RUN_MARK}</div>}
      </div>
      {body}
      <div style={{ display: "flex", flexGrow: 1 }} />
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 22, color: C.mute }}>
        <div style={{ display: "flex" }}>{footLeft}</div>
        <div style={{ display: "flex", alignItems: "center" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logo} width={124} height={32} alt="" style={{ marginRight: 12 }} />
          Data by Coingecko API
        </div>
      </div>
    </div>
  );
}

const usdShort = (x: number | null | undefined) => {
  if (x === null || x === undefined || !Number.isFinite(x)) return "n/a";
  if (x >= 1e9) return `$${(x / 1e9).toFixed(1)}B`;
  if (x >= 1e6) return `$${(x / 1e6).toFixed(0)}M`;
  if (x >= 1e3) return `$${Math.round(x).toLocaleString("en-US")}`;
  return `$${x.toFixed(x >= 1 ? 0 : 2)}`;
};
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const n = (x: number | null | undefined) => (x === null || x === undefined ? "n/a" : x.toLocaleString("en-US"));

/** Checker vs X-Ray (+ what happened after, when a later CoinGecko snapshot exists). */
export function tokenCard(r: Report, deep: { range: string; tail: number } | null = null): { body: ReactNode; foot: string } {
  const ev = evaluate(r, { highConfidenceOnly: false, includeNonPersons: false, engine: "v1.2" });
  const ax = holderAxis(r, ev.entities);
  const since = sinceScan(r, ev.entities);
  const cg = r.market.cgTop10Pct;
  const checker = `${n(r.market.holderCount)} holders · top 10 ${cg === null ? "n/a" : `${cg.toFixed(1)}%`}`;
  const xray = ax.synthetic
    ? `${ax.largestEntityWallets} of ${ax.personWallets} top wallets: one entity`
    : `${Math.round(ax.linkedShare * 100)}% of top-40 wallets linked · real top 10 ${ev.metrics.realTop10.toFixed(1)}%`;
  const now = since?.now;
  const after = now && now.at - r.generatedAt > 6 * 3600_000
    ? `${day(now.at)}: FDV ${usdShort(r.market.fdvUsd)} → ${usdShort(now.fdvUsd)} · holders ${n(r.market.holderCount)} → ${n(now.holderCount)}`
    : null;
  const col = (label: string, value: string, color: string, size: number) => (
    <div style={{ display: "flex", flexDirection: "column", width: 520 }}>
      <div style={{ fontSize: 24, color: C.mute, textTransform: "uppercase", letterSpacing: 3 }}>{label}</div>
      <div style={{ fontSize: size, fontWeight: 700, color, marginTop: 10, lineHeight: 1.1 }}>{value}</div>
    </div>
  );
  const body = (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", fontSize: 56, fontWeight: 700, marginTop: 22 }}>{`$${r.token.symbol}`}</div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 26 }}>
        {col("What a checker sees", checker, C.text, 46)}
        <div style={{ display: "flex", flexDirection: "column", width: 520 }}>
          {col("What X-Ray sees", xray, ax.synthetic ? C.hidden : C.ray, ax.synthetic ? 46 : 38)}
          {deep && (
            <div style={{ display: "flex", fontSize: 26, color: C.text, marginTop: 12, lineHeight: 1.25 }}>
              {`Beyond the top 40: an estimated ${deep.range} of ${deep.tail.toLocaleString("en-US")} smaller holders share a first funder`}
            </div>
          )}
        </div>
      </div>
      {after && (
        <div style={{ display: "flex", flexDirection: "column", marginTop: deep ? 18 : 30, padding: "12px 20px", border: `2px solid ${C.line}`, borderRadius: 14 }}>
          <div style={{ display: "flex", fontSize: 22, color: C.mute, textTransform: "uppercase", letterSpacing: 3 }}>What happened after</div>
          <div style={{ display: "flex", fontSize: 32, color: C.text, marginTop: 6 }}>{after}</div>
        </div>
      )}
    </div>
  );
  return { body, foot: `Scan ${new Date(r.generatedAt).toISOString().slice(0, 16).replace("T", " ")} UTC · engine v1.2` };
}

/** Study figure for the home and /report cards (engine v1.2, exposure at T0). */
export function studyLine(s: { headline: { synthetic: number }; n: { scanned: number } } | null): string {
  return s ? `In ${s.headline.synthetic} of ${s.n.scanned} launchpad tokens, one entity controls 20+ of the 40 largest holder wallets.` : "A pre-registered study of 250 Solana launchpad tokens.";
}
