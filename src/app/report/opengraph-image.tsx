import { ImageResponse } from "next/og";
import { cachedExploratory, cachedStudy } from "@/lib/analysis";
import { summarySentence } from "@/lib/verdicts";
import { loadCohortFile } from "@/lib/study";
import { C, OG_SIZE, ogFrame, studyLine } from "@/lib/ogCard";

export const alt = "Holder X-Ray study: who really owns Solana's launchpad tokens";
export const size = OG_SIZE;
export const contentType = "image/png";
export const dynamic = "force-dynamic";

export default async function Image() {
  const c = loadCohortFile();
  const s = c ? cachedStudy("v1.2") : null;
  const final = c ? summarySentence(cachedStudy("v1"), cachedExploratory()) : null;
  const body = (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", fontSize: 26, marginTop: 30, color: C.hidden, letterSpacing: 4, textTransform: "uppercase" }}>Pre-registered study · December 2026</div>
      <div style={{ display: "flex", fontSize: 60, fontWeight: 700, marginTop: 12, lineHeight: 1.1 }}>Who really owns Solana&apos;s launchpad tokens</div>
      <div style={{ display: "flex", fontSize: 38, marginTop: 26, lineHeight: 1.25 }}>{studyLine(s)}</div>
      <div style={{ display: "flex", fontSize: 28, marginTop: 22, color: C.mute }}>
        {final ?? (c ? `${c.cohort.length} tokens + ${c.control.length} control, frozen ${c.t0.slice(0, 16).replace("T", " ")} UTC · 7-day tests 14 Dec, published whatever they show` : "")}
      </div>
    </div>
  );
  return new ImageResponse(await ogFrame(body, "Engine v1.2 (exposure) · confirmatory tests on registered engine v1"), size);
}
