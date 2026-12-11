import { loadReport, loadView } from "@/lib/scan";
import { extendOffer } from "@/lib/scanManager";
import { scannedExamples } from "@/lib/tracked";
import { json, validMint } from "@/lib/http";
import { reportPayload } from "@/lib/payload";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ mint: string }> }) {
  const mint = validMint((await ctx.params).mint);
  if (!mint) return json({ error: "Not a valid Solana mint address" }, 400);
  const u = new URL(req.url);
  const v = loadView(mint, u.searchParams.get("view"));
  if (!v) return json({ error: "not scanned yet" }, 404);
  const { report } = v;
  return json({ view: v.info, extend: extendOffer(loadReport(mint)), examples: report.coverage.fundingMode === "paused" ? scannedExamples(mint) : [], ...reportPayload(report, { highConfidenceOnly: u.searchParams.get("high") === "1", includeNonPersons: u.searchParams.get("np") === "1", engine: u.searchParams.get("engine") === "v1" ? "v1" : "v1.2" }) });
}
