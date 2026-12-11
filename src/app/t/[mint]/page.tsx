import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isSolanaAddress } from "@/lib/base58";
import { loadReport, loadView } from "@/lib/scan";
import { extendOffer } from "@/lib/scanManager";
import { scannedExamples } from "@/lib/tracked";
import { reportPayload } from "@/lib/payload";
import { ReportView } from "@/components/ReportView";
import { deepState } from "@/lib/deep";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ mint: string }> }): Promise<Metadata> {
  const { mint } = await params;
  const r = isSolanaAddress(mint) ? (loadView(mint)?.report ?? null) : null;
  const title = r ? `${r.token.symbol} — Holder X-Ray` : "Holder X-Ray";
  return { title, description: "What a holder checker sees vs what the on-chain evidence shows. Data by Coingecko API." };
}

// Server-rendered when a report is cached: the HTML already contains the numbers; a cold mint
// starts the live scan in the browser. Cohort tokens open on the T0 baseline scan (?view=latest for
// the newest scan).
export default async function TokenPage({ params, searchParams }: { params: Promise<{ mint: string }>; searchParams: Promise<{ view?: string }> }) {
  const { mint } = await params;
  const { view } = await searchParams;
  if (!isSolanaAddress(mint)) notFound();
  const v = loadView(mint, view);
  const initial = v ? { view: v.info, extend: extendOffer(loadReport(mint)), examples: v.report.coverage.fundingMode === "paused" ? scannedExamples(mint) : [], ...reportPayload(v.report, { highConfidenceOnly: false, includeNonPersons: false }) } : null;
  const deep = v ? deepState(mint) : null;
  return <ReportView mint={mint} initial={JSON.parse(JSON.stringify(initial))} deep={deep ? JSON.parse(JSON.stringify(deep)) : null} />;
}
