import { cg } from "@/lib/coingecko";
import { clientId, json, validMint } from "@/lib/http";
import { listReports } from "@/lib/listing";
import { rateLimit } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

// Read-only: the wallet's Solana token balances (CoinGecko onchain wallet balances), joined with
// Holder X-Ray reports. Nothing is signed; the address is not stored.
export async function GET(req: Request, ctx: { params: Promise<{ address: string }> }) {
  const rl = rateLimit(`bags:${clientId(req)}`, 10);
  if (!rl.ok) return json({ error: "rate limited", retryAfterSeconds: rl.retryAfter }, 429);
  const address = validMint((await ctx.params).address);
  if (!address) return json({ error: "Not a valid Solana address" }, 400);
  let balances;
  try {
    balances = (await cg.walletBalances(address)).data.data.attributes.balances;
  } catch {
    return json({ error: "Balances unavailable right now" }, 502);
  }
  const reports = new Map(listReports().map((r) => [r.mint, r]));
  const tokens = balances
    .filter((b) => b.token_type !== "native" && validMint(b.address))
    .map((b) => {
      const r = reports.get(b.address);
      return {
        mint: b.address, symbol: b.symbol, name: b.name,
        valueUsd: b.value_usd === null ? null : Number(b.value_usd),
        scanned: !!r,
        naive: r?.naive ?? null, real: r?.real ?? null, hidden: r?.hidden ?? null,
        linkedShare: r?.linkedShare ?? null, synthetic: r?.synthetic ?? null, largestWallets: r?.largestWallets ?? null,
        scannedAt: r ? new Date(r.generatedAt).toISOString() : null,
      };
    })
    // Scanned tokens first, then by value: what the holder owns most of comes first.
    .sort((a, b) => Number(b.scanned) - Number(a.scanned) || (b.valueUsd ?? 0) - (a.valueUsd ?? 0));
  return json({ tokens }, 200, { "cache-control": "private, max-age=60" });
}
