import { cg } from "@/lib/coingecko";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

// Search Solana tokens by ticker or name (CoinGecko onchain pool search), deduplicated by mint.
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") || "").trim().slice(0, 40);
  if (q.length < 2) return json({ results: [] });
  try {
    const r = await cg.search(q);
    const tokens = new Map((r.data.included || []).filter((i) => i.type === "token").map((i) => [i.id, i.attributes]));
    const seen = new Set<string>();
    const results: { mint: string; symbol: string; name: string; liquidityUsd: number | null }[] = [];
    for (const p of r.data.data || []) {
      const t = tokens.get(p.relationships.base_token.data.id);
      if (!t || seen.has(t.address)) continue;
      seen.add(t.address);
      results.push({ mint: t.address, symbol: t.symbol, name: t.name, liquidityUsd: p.attributes.reserve_in_usd ? Number(p.attributes.reserve_in_usd) : null });
    }
    return json({ results: results.slice(0, 8) });
  } catch (e) {
    return json({ results: [], error: (e as Error).message.slice(0, 120) }, 502);
  }
}
