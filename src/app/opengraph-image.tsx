import { ImageResponse } from "next/og";
import { loadView } from "@/lib/scan";
import { cachedExploratory, cachedStudy } from "@/lib/analysis";
import { preliminarySentence, summarySentence } from "@/lib/verdicts";
import { loadCohortFile } from "@/lib/study";
import { holderAxis } from "@/lib/payload";
import { evaluate } from "@/lib/scan";
import { C, OG_SIZE, ogFrame, ogSentenceSize, studyLine } from "@/lib/ogCard";

export const alt = "Holder X-Ray: wallets aren't people";
export const size = OG_SIZE;
export const contentType = "image/png";
export const dynamic = "force-dynamic";

const EXAMPLE = "sinp3FLUBfTbB95YbpErcaWMhseckaaP9Z2LYjxpump";

export default async function Image() {
  const s = loadCohortFile() ? cachedStudy("v1.2") : null;
  const final = s ? summarySentence(cachedStudy("v1"), cachedExploratory()) : null;
  const prelim = s && !final ? preliminarySentence(cachedStudy("v1"), s) : null;
  const r = loadView(EXAMPLE)?.report ?? null;
  const ax = r ? holderAxis(r, evaluate(r, { highConfidenceOnly: false, includeNonPersons: false, engine: "v1.2" }).entities) : null;
  const body = (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", fontSize: 96, fontWeight: 700, marginTop: 30 }}>
        Wallets aren&apos;t<span style={{ color: C.ray, marginLeft: 26 }}>people.</span>
      </div>
      <div style={{ display: "flex", fontSize: 38, marginTop: 24, color: C.text, lineHeight: 1.25 }}>{studyLine(s)}</div>
      {final && <div style={{ display: "flex", fontSize: ogSentenceSize(final), marginTop: 26, color: C.hidden, lineHeight: 1.25 }}>{final}</div>}
      {prelim && (
        <div style={{ display: "flex", fontSize: 28, marginTop: 26, color: C.hidden, lineHeight: 1.25 }}>
          Preliminary ({prelim.h}-day): {prelim.text}
        </div>
      )}
      {!final && !prelim && r && ax && (
        <div style={{ display: "flex", marginTop: 34, fontSize: 32, color: C.mute }}>
          ${r.token.symbol}: {r.market.holderCount?.toLocaleString("en-US")} holders, top 10 {r.market.cgTop10Pct?.toFixed(1)}% →
          <span style={{ color: C.hidden, marginLeft: 12 }}>{ax.largestEntityWallets} of {ax.personWallets} top wallets: one entity</span>
        </div>
      )}
    </div>
  );
  return new ImageResponse(await ogFrame(body, "Exposure at T0 (7 Dec 2026) · engine v1.2"), size);
}
