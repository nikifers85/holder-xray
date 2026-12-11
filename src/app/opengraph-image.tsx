import { ImageResponse } from "next/og";
import { loadView } from "@/lib/scan";
import { cachedStudy } from "@/lib/analysis";
import { homeCardFigures } from "@/lib/verdicts";
import { DRY_RUN_MARK, STUDY_DRY_RUN } from "@/lib/dryRun";
import { loadCohortFile } from "@/lib/study";
import { holderAxis } from "@/lib/payload";
import { evaluate } from "@/lib/scan";
import { C, OG_SIZE, ogFrame } from "@/lib/ogCard";

export const alt = "Holder X-Ray: wallets aren't people";
export const size = OG_SIZE;
export const contentType = "image/png";
export const dynamic = "force-dynamic";

const EXAMPLE = "sinp3FLUBfTbB95YbpErcaWMhseckaaP9Z2LYjxpump";

// Addendum 11-dic (c) §2: readable at X card size. The long sentence stays on the home page; the card shows two
// large figures (share dead, flagged vs the rest) and one small line, all from the study tables.
export default async function Image() {
  const fig = loadCohortFile() ? homeCardFigures(cachedStudy("v1")) : null;
  const r = !fig ? loadView(EXAMPLE)?.report ?? null : null;
  const ax = r ? holderAxis(r, evaluate(r, { highConfidenceOnly: false, includeNonPersons: false, engine: "v1.2" }).entities) : null;
  const figure = (value: string, label: string, color: string) => (
    <div style={{ display: "flex", flexDirection: "column", marginRight: 90 }}>
      <div style={{ display: "flex", fontSize: 118, fontWeight: 700, color, lineHeight: 1 }}>{value}</div>
      <div style={{ display: "flex", fontSize: 32, color, marginTop: 10 }}>{label}</div>
    </div>
  );
  const body = (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", fontSize: 80, fontWeight: 700, marginTop: 18 }}>
        Wallets aren&apos;t<span style={{ color: C.ray, marginLeft: 22 }}>people.</span>
      </div>
      {fig && (
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 30, marginTop: 16, color: C.text }}>Launchpad tokens where one entity holds 20+ of the 40 largest wallets:</div>
          <div style={{ display: "flex", marginTop: 22 }}>
            {figure(`${fig.A}%`, `dead after ${fig.h} day${fig.h > 1 ? "s" : ""}`, C.hidden)}
            {figure(`${fig.B}%`, "of the rest", C.mute)}
          </div>
          <div style={{ display: "flex", fontSize: 22, marginTop: 20, color: C.mute, lineHeight: 1.3 }}>
            {STUDY_DRY_RUN ? `${DRY_RUN_MARK} · ` : ""}{fig.small}
          </div>
        </div>
      )}
      {!fig && r && ax && (
        <div style={{ display: "flex", marginTop: 34, fontSize: 32, color: C.mute }}>
          ${r.token.symbol}: {r.market.holderCount?.toLocaleString("en-US")} holders, top 10 {r.market.cgTop10Pct?.toFixed(1)}% →
          <span style={{ color: C.hidden, marginLeft: 12 }}>{ax.largestEntityWallets} of {ax.personWallets} top wallets: one entity</span>
        </div>
      )}
    </div>
  );
  return new ImageResponse(await ogFrame(body, fig ? "" : "Exposure at T0 (7 Dec 2026) · engine v1.2"), size);
}
