import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isSolanaAddress } from "@/lib/base58";
import { loadReport } from "@/lib/scan";
import { reportPayload } from "@/lib/payload";
import { ReportView } from "@/components/ReportView";
import { deepState } from "@/lib/deep";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ mint: string }> }): Promise<Metadata> {
  const { mint } = await params;
  const r = isSolanaAddress(mint) ? loadReport(mint) : null;
  const title = r ? `${r.token.symbol} — Holder X-Ray` : "Holder X-Ray";
  return { title, description: "What a holder checker sees vs what the on-chain evidence shows. Data by Coingecko API." };
}

// Server-rendered when a report is cached: the HTML already contains the numbers; a cold mint
// starts the live scan in the browser.
export default async function TokenPage({ params }: { params: Promise<{ mint: string }> }) {
  const { mint } = await params;
  if (!isSolanaAddress(mint)) notFound();
  const r = loadReport(mint);
  const initial = r ? reportPayload(r, { highConfidenceOnly: false, includeNonPersons: false }) : null;
  const deep = r ? deepState(mint) : null;
  return <ReportView mint={mint} initial={JSON.parse(JSON.stringify(initial))} deep={deep ? JSON.parse(JSON.stringify(deep)) : null} />;
}
