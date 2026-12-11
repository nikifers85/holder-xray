import { getDb } from "@/lib/db";
import { json, validMint } from "@/lib/http";

export const dynamic = "force-dynamic";

// Daily market snapshots of a cohort or control token, as stored by the study's snapshot job (CoinGecko token
// data + holder count). Derived numbers only, no raw API responses, no API calls. Used by the demo video for
// fixed, dated figures (Addendum 11-dic §1.1–1.2).
export async function GET(_req: Request, ctx: { params: Promise<{ mint: string }> }) {
  const mint = validMint((await ctx.params).mint);
  if (!mint) return json({ error: "Not a valid Solana mint address" }, 400);
  const rows = getDb()
    .prepare("SELECT day, taken_at, json FROM snapshots WHERE mint = ? AND day GLOB '[0-9][0-9][0-9][0-9]-*' ORDER BY day")
    .all(mint) as { day: string; taken_at: number; json: string }[];
  if (!rows.length) return json({ error: "No stored snapshots: only study tokens have them" }, 404);
  const snapshots = rows.map((r) => {
    const s = JSON.parse(r.json) as { takenAt?: number; priceUsd: number | null; fdvUsd: number | null; liquidityUsd: number | null; volume24hUsd: number | null; holderCount: number | null; error?: string };
    return { day: r.day, at: s.takenAt ?? r.taken_at, priceUsd: s.priceUsd, fdvUsd: s.fdvUsd, liquidityUsd: s.liquidityUsd, volume24hUsd: s.volume24hUsd, holderCount: s.holderCount, missing: !!s.error };
  });
  return json({ mint, snapshots, source: "CoinGecko API (daily snapshots)", attribution: { text: "Data by Coingecko API", url: "https://www.coingecko.com/en/api/" } }, 200, { "cache-control": "public, max-age=300" });
}
