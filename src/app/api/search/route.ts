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
    // One row per mint: liquidity and 24 h volume summed over the token's pools in the results, FDV from its deepest
    // pool. Sorted by 24 h volume, then liquidity: a copy can report a huge "liquidity" in one pool nobody trades
    // (a fake POPCAT showed $213M of liquidity and $105 of volume, 12-dic (b) §5), but not the real token's volume.
    const by = new Map<string, { mint: string; symbol: string; name: string; liquidityUsd: number | null; fdvUsd: number | null; best: number; vol: number }>();
    const n = (x: string | null | undefined) => (x === null || x === undefined || x === "" || !Number.isFinite(Number(x)) ? null : Number(x));
    for (const p of r.data.data || []) {
      const t = tokens.get(p.relationships.base_token.data.id);
      if (!t) continue;
      const liq = n(p.attributes.reserve_in_usd);
      const fdv = n(p.attributes.fdv_usd);
      const vol = n(p.attributes.volume_usd?.h24) ?? 0;
      const cur = by.get(t.address);
      if (!cur) {
        by.set(t.address, { mint: t.address, symbol: t.symbol, name: t.name, liquidityUsd: liq, fdvUsd: fdv, best: liq ?? -1, vol });
        continue;
      }
      cur.vol += vol;
      if (liq !== null) cur.liquidityUsd = (cur.liquidityUsd ?? 0) + liq;
      if ((liq ?? -1) > cur.best) {
        cur.best = liq ?? -1;
        if (fdv !== null) cur.fdvUsd = fdv;
      }
      if (cur.fdvUsd === null) cur.fdvUsd = fdv;
    }
    const results = [...by.values()]
      .sort((a, b) => b.vol - a.vol || (b.liquidityUsd ?? -1) - (a.liquidityUsd ?? -1))
      .map(({ best: _b, vol, ...x }) => (void _b, { ...x, volume24hUsd: vol }));
    return json({ results: results.slice(0, 8) });
  } catch (e) {
    return json({ results: [], error: (e as Error).message.slice(0, 120) }, 502);
  }
}
