import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isSolanaAddress } from "@/lib/base58";
import { loadReport } from "@/lib/scan";
import { ReportView } from "@/components/ReportView";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ mint: string }> }): Promise<Metadata> {
  const { mint } = await params;
  const r = isSolanaAddress(mint) ? loadReport(mint) : null;
  const title = r ? `${r.token.symbol} — Holder X-Ray` : "Holder X-Ray";
  return { title, description: "Naive vs real top-10 holders, with on-chain evidence. Data by Coingecko API." };
}

export default async function TokenPage({ params }: { params: Promise<{ mint: string }> }) {
  const { mint } = await params;
  if (!isSolanaAddress(mint)) notFound();
  return <ReportView mint={mint} />;
}
