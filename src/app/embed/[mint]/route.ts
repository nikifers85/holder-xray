import { isSolanaAddress } from "@/lib/base58";
import { evaluate, loadView } from "@/lib/scan";

export const dynamic = "force-dynamic";

// Standalone embeddable card (iframe). Plain HTML, no scripts; attribution inside the card.
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export async function GET(req: Request, ctx: { params: Promise<{ mint: string }> }) {
  const { mint } = await ctx.params;
  const base = process.env.PUBLIC_URL || new URL(req.url).origin;
  // Study tokens show their pinned T0 baseline, like their token page; a rescan never changes the card (12-dic (c) §3.2).
  const r = isSolanaAddress(mint) ? (loadView(mint)?.report ?? null) : null;
  const m = r ? evaluate(r, { highConfidenceOnly: false, includeNonPersons: false, engine: "v1.2" }).metrics : null;
  const cell = (label: string, v: string, c: string) => `<div><div class="l">${label}</div><div class="v" style="color:${c}">${v}</div></div>`;
  const body = m
    ? `<div class="row">${cell("Naive top 10", `${m.naiveTop10.toFixed(1)}%`, "#c9d3e0")}${cell("Real top 10", `${m.realTop10.toFixed(1)}%`, "#5ef2d6")}${cell("Hidden, at least", `+${m.hiddenConcentration.toFixed(1)} pts`, "#ffb547")}</div>
       <p class="s">Largest entity: ${m.largestEntity ? `${m.largestEntity.pct.toFixed(2)}% across ${m.largestEntity.wallets} wallets` : "none found"} · top holders as of ${new Date(r!.generatedAt).toISOString().slice(0, 16).replace("T", " ")} UTC</p>`
    : `<p class="s">Not scanned yet. <a href="${base}/t/${esc(mint)}" target="_blank" rel="noopener">Scan it on Holder X-Ray</a>.</p>`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Holder X-Ray${r ? ` · ${esc(r.token.symbol)}` : ""}</title>
<style>body{margin:0;background:#06080c;color:#e6edf6;font:14px/1.4 system-ui,sans-serif}.c{border:1px solid #1c2433;border-radius:14px;padding:14px 16px;background:#0b0f16}
a{color:#5ef2d6}.h{display:flex;justify-content:space-between;align-items:center}.t{font-weight:700;font-size:16px}.row{display:flex;gap:22px;margin-top:10px;flex-wrap:wrap}
.l{font-size:12px;color:#7d8aa0}.v{font-size:26px;font-weight:700;font-variant-numeric:tabular-nums}.s{color:#7d8aa0;font-size:12px;margin:8px 0 0}.f{display:flex;justify-content:space-between;margin-top:10px;font-size:12px;color:#7d8aa0;align-items:center}.f img{height:16px;vertical-align:middle;margin-right:6px;border-radius:3px}</style></head>
<body><div class="c"><div class="h"><span class="t">${r ? `$${esc(r.token.symbol)}` : "Solana token"}</span><a href="${base}/t/${esc(mint)}" target="_blank" rel="noopener">Holder X-Ray ↗</a></div>${body}
<div class="f"><span>Linked wallets = probable common control, with evidence.</span><a href="https://www.coingecko.com/en/api/" target="_blank" rel="noopener"><img src="${base}/coingecko-logo-dark.png" alt="CoinGecko">Data by Coingecko API</a></div></div></body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=600", "content-security-policy": "default-src 'none'; img-src *; style-src 'unsafe-inline'; frame-ancestors *" } });
}
