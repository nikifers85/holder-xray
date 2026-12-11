import { startScan } from "@/lib/scanManager";
import { clientId, json, validMint } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { mint?: string; force?: boolean; extend?: boolean };
  const mint = validMint(body.mint);
  if (!mint) return json({ error: "Not a valid Solana mint address" }, 400);
  const r = startScan(mint, clientId(req), !!body.force, !!body.extend);
  if (r.status === "cached") return json({ status: "cached", generatedAt: r.report.generatedAt });
  if (r.status === "limited") return json({ status: "limited", reason: r.reason, generatedAt: r.report?.generatedAt ?? null }, r.report ? 200 : 429);
  return json({ status: "running", steps: r.job.steps });
}
