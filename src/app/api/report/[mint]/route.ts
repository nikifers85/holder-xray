import { evaluate, loadReport } from "@/lib/scan";
import { json, validMint } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ mint: string }> }) {
  const mint = validMint((await ctx.params).mint);
  if (!mint) return json({ error: "Not a valid Solana mint address" }, 400);
  const report = loadReport(mint);
  if (!report) return json({ error: "not scanned yet" }, 404);
  const u = new URL(req.url);
  const opts = { highConfidenceOnly: u.searchParams.get("high") === "1", includeNonPersons: u.searchParams.get("np") === "1" };
  const ev = evaluate(report, opts);
  const { behaviorInputs: _omit, ...publicReport } = report;
  void _omit;
  return json({ report: publicReport, options: opts, ...ev });
}
