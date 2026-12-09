import { evaluate, loadView } from "@/lib/scan";
import { holderAxis } from "@/lib/payload";
import { clientId, json, validMint } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

const LIMIT = Number(process.env.API_PER_MIN || 30);
const r2 = (v: number | null | undefined) => (typeof v === "number" ? Math.round(v * 100) / 100 : v ?? null);
const base = (req: Request) => (process.env.PUBLIC_URL || new URL(req.url).origin).replace(/\/$/, "");

// Public JSON API: derived metrics only (no raw CoinGecko responses). Serves the latest cached scan;
// it never starts a scan (use the website for that).
export async function GET(req: Request, ctx: { params: Promise<{ mint: string }> }) {
  const rl = rateLimit(`v1:${clientId(req)}`, LIMIT);
  if (!rl.ok) return json({ error: "rate limited", retryAfterSeconds: rl.retryAfter }, 429, { "retry-after": String(rl.retryAfter) });
  const mint = validMint((await ctx.params).mint);
  if (!mint) return json({ error: "Not a valid Solana mint address" }, 400);
  const u = new URL(req.url);
  const v = loadView(mint, u.searchParams.get("view"));
  if (!v) return json({ error: "not scanned yet", scanUrl: `/t/${mint}` }, 404);
  const r = v.report;
  const engine = u.searchParams.get("engine") === "v1" ? "v1" : "v1.2";
  const ev = evaluate(r, { highConfidenceOnly: u.searchParams.get("high") === "1", includeNonPersons: u.searchParams.get("np") === "1", engine });
  const axis = holderAxis(r, ev.entities);
  return json(
    {
      mint,
      symbol: r.token.symbol,
      scannedAt: new Date(r.generatedAt).toISOString(),
      view: v.info.view,
      metrics: Object.fromEntries(Object.entries(ev.metrics).map(([k, v]) => [k, typeof v === "number" ? r2(v) : v && typeof v === "object" && "pct" in v ? { ...v, pct: r2((v as { pct: number }).pct) } : v])),
      axis: (({ coverage, ...a }) => ({ ...a, linkedShare: r2(a.linkedShare * 100), coveragePct: r2(coverage.coverage * 100), coverage: { ...coverage, coverage: undefined } }))(axis),
      market: {
        priceUsd: r.market.priceUsd, fdvUsd: r2(r.market.fdvUsd), marketCapUsd: r2(r.market.marketCapUsd), liquidityUsd: r2(r.market.liquidityUsd),
        volume24hUsd: r2(r.market.volume24hUsd), holderCount: r.market.holderCount, coingeckoTop10Pct: r2(r.market.cgTop10Pct), asOf: new Date(r.generatedAt).toISOString(),
      },
      entities: ev.entities.map((e) => ({ id: e.id, pct: r2(e.pct), valueUsd: r2(e.valueUsd),
        economics: { avgEntryUsd: e.economics.avgEntryUsd, multiple: r2(e.economics.multiple), unrealizedUsd: r2(e.economics.unrealizedUsd), realizedUsd: r2(e.economics.realizedUsd), buys: e.economics.buys, sells: e.economics.sells, pnlCoveragePct: r2(e.economics.pnlCoverage * 100) }, wallets: e.members.length, confidence: e.confidence, signals: e.signals, members: e.members, behavior: e.behavior ?? null })),
      links: ev.groupsUsed.map((g) => ({ id: g.id, signal: g.signal, confidence: g.confidence, members: g.members, evidence: { ...g.evidence, accounts: [...new Set(g.evidence.accounts)] } })),
      summary: ev.summary.sentences,
      attribution: { text: "Data by Coingecko API", url: "https://www.coingecko.com/en/api/" },
      units: { pct: "percent of total supply, 2 decimals", "axis.linkedShare": "percent of top-40 person wallets" },
      engine: { version: engine, scannedWith: r.engine ?? { version: "v1", commit: null }, note: "v1.2 is the default (product engine, frozen until after submission); ?engine=v1 gives the engine registered for the study" },
      method: `${base(req)}/method`,
      report: `${base(req)}/t/${mint}`,
    },
    200,
    { "cache-control": "public, max-age=60", "access-control-allow-origin": "*" },
  );
}
