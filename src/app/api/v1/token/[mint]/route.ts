import { evaluate, loadReport } from "@/lib/scan";
import { clientId, json, validMint } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

const LIMIT = Number(process.env.API_PER_MIN || 30);

// Public JSON API: derived metrics only (no raw CoinGecko responses). Serves the latest cached scan;
// it never starts a scan (use the website for that).
export async function GET(req: Request, ctx: { params: Promise<{ mint: string }> }) {
  const rl = rateLimit(`v1:${clientId(req)}`, LIMIT);
  if (!rl.ok) return json({ error: "rate limited", retryAfterSeconds: rl.retryAfter }, 429, { "retry-after": String(rl.retryAfter) });
  const mint = validMint((await ctx.params).mint);
  if (!mint) return json({ error: "Not a valid Solana mint address" }, 400);
  const r = loadReport(mint);
  if (!r) return json({ error: "not scanned yet", scanUrl: `/t/${mint}` }, 404);
  const u = new URL(req.url);
  const ev = evaluate(r, { highConfidenceOnly: u.searchParams.get("high") === "1", includeNonPersons: u.searchParams.get("np") === "1" });
  return json(
    {
      mint,
      symbol: r.token.symbol,
      scannedAt: new Date(r.generatedAt).toISOString(),
      metrics: ev.metrics,
      entities: ev.entities.map((e) => ({ id: e.id, pct: e.pct, wallets: e.members.length, confidence: e.confidence, signals: e.signals, members: e.members, behavior: e.behavior ?? null })),
      links: ev.groupsUsed.map((g) => ({ id: g.id, signal: g.signal, confidence: g.confidence, members: g.members, evidence: g.evidence })),
      summary: ev.summary.sentences,
      attribution: { text: "Data by Coingecko API", url: "https://www.coingecko.com/en/api/" },
      method: "/method",
    },
    200,
    { "cache-control": "public, max-age=60", "access-control-allow-origin": "*" },
  );
}
