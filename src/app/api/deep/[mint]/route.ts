import { clientId, json, validMint } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { deepEligibility, deepResult, runDeep } from "@/lib/deep";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ mint: string }> }) {
  const mint = validMint((await ctx.params).mint);
  if (!mint) return json({ error: "Not a valid Solana mint address" }, 400);
  return json({ eligibility: deepEligibility(mint), result: deepResult(mint) });
}

// Starts a Deep X-ray in the background. At most 3 per client per hour; a finished result is reused for 7 days.
export async function POST(req: Request, ctx: { params: Promise<{ mint: string }> }) {
  const mint = validMint((await ctx.params).mint);
  if (!mint) return json({ error: "Not a valid Solana mint address" }, 400);
  const el = deepEligibility(mint);
  if (!el.ok) return json({ error: el.reason }, 400);
  const prev = deepResult(mint);
  if (prev && (prev.status === "running" && Date.now() - prev.startedAt < 30 * 60_000)) return json({ result: prev });
  if (prev && prev.status === "done" && Date.now() - prev.startedAt < 7 * 864e5) return json({ result: prev });
  const rl = rateLimit(`deep:${clientId(req)}`, 3, 3600_000);
  if (!rl.ok) return json({ error: "limit reached", retryAfterSeconds: rl.retryAfter }, 429);
  void runDeep(mint);
  return json({ result: deepResult(mint) }, 202);
}
