import { loadReport } from "@/lib/scan";
import { json, validMint } from "@/lib/http";
import { reportPayload } from "@/lib/payload";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ mint: string }> }) {
  const mint = validMint((await ctx.params).mint);
  if (!mint) return json({ error: "Not a valid Solana mint address" }, 400);
  const report = loadReport(mint);
  if (!report) return json({ error: "not scanned yet" }, 404);
  const u = new URL(req.url);
  return json(reportPayload(report, { highConfidenceOnly: u.searchParams.get("high") === "1", includeNonPersons: u.searchParams.get("np") === "1", engine: u.searchParams.get("engine") === "v1" ? "v1" : "v1.2" }));
}
