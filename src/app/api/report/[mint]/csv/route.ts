import { evaluate, loadView } from "@/lib/scan";
import { validMint } from "@/lib/http";

export const dynamic = "force-dynamic";

const esc = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// Derived metrics and on-chain evidence only (no raw API responses).
export async function GET(req: Request, ctx: { params: Promise<{ mint: string }> }) {
  const mint = validMint((await ctx.params).mint);
  const report = mint ? (loadView(mint, new URL(req.url).searchParams.get("view"))?.report ?? null) : null;
  if (!report || !mint) return new Response("not scanned yet", { status: 404 });
  const ev = evaluate(report, { highConfidenceOnly: false, includeNonPersons: false, engine: "v1.2" });
  const entityOf = new Map<string, string>();
  ev.entities.forEach((e) => e.members.forEach((m) => entityOf.set(m, e.id)));
  const rows = [
    ["# Holder X-Ray export", report.token.symbol, mint, new Date(report.generatedAt).toISOString(), "Data by Coingecko API (https://www.coingecko.com/en/api/)"],
    ["rank", "wallet", "pct_supply", "kind", "kind_reason", "entity", "first_funder", "funding_root", "root_note", "funded_at_utc", "funding_tx", "avg_buy_usd", "buys", "sells", "unrealized_pnl_usd", "source"],
    ...report.holders.map((h) => [
      h.rank, h.address, h.pct.toFixed(4), h.kind, h.kindReason, entityOf.get(h.address) || "",
      h.funding?.funder || (h.fundingStatus === "unavailable" ? "not available" : "unknown"), h.funding?.root || "", h.funding?.rootNote || "",
      h.funding?.ts ? new Date(h.funding.ts * 1000).toISOString() : "", h.funding?.signature || "",
      h.pnl?.avgBuyUsd ?? "unknown", h.pnl?.buys ?? "unknown", h.pnl?.sells ?? "unknown", h.pnl?.unrealizedUsd ?? "unknown", h.source,
    ]),
  ];
  const body = rows.map((r) => r.map(esc).join(",")).join("\n");
  return new Response(body, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="holder-xray-${report.token.symbol}-${mint.slice(0, 6)}.csv"` },
  });
}
