import { cg } from "@/lib/coingecko";
import { json, validMint } from "@/lib/http";

export const dynamic = "force-dynamic";

// Holders over time (CoinGecko holders_chart, 30 d) and price (CoinGecko token OHLCV, 4 h closes).
// Both are cached server-side (1 h / 10 min); only derived series are returned.
export async function GET(_req: Request, ctx: { params: Promise<{ mint: string }> }) {
  const mint = validMint((await ctx.params).mint);
  if (!mint) return json({ error: "Not a valid Solana mint address" }, 400);
  const [h, p] = await Promise.allSettled([cg.holdersChart(mint), cg.ohlcv(mint, "hour", 4, 180)]);
  const holders =
    h.status === "fulfilled"
      ? (h.value.data.data?.attributes?.token_holders_list || [])
          .map(([t, n]) => [Date.parse(t), Number(n)] as [number, number])
          .filter(([t, n]) => Number.isFinite(t) && Number.isFinite(n))
          .sort((a, b) => a[0] - b[0])
      : null;
  const price =
    p.status === "fulfilled"
      ? (p.value.data.data?.attributes?.ohlcv_list || [])
          .map((r) => [r[0] * 1000, r[4]] as [number, number])
          .filter(([, c]) => Number.isFinite(c) && c > 0)
          .sort((a, b) => a[0] - b[0])
      : null;
  return json({ holders, price, source: "CoinGecko API" }, 200, { "cache-control": "public, max-age=300" });
}
