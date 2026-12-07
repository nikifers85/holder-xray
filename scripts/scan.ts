import "./env";
import { evaluate, scanToken } from "../src/lib/scan";
import { callTotals } from "../src/lib/db";

// Usage: npx tsx scripts/scan.ts <mint> — runs a full scan and prints the headline metrics.
async function main() {
  const mint = process.argv[2];
  let last = "";
  const r = await scanToken(mint, (step, detail) => {
    if (step !== last) console.log(`[${step}] ${detail || ""}`);
    last = step;
  });
  const e = evaluate(r, { highConfidenceOnly: false, includeNonPersons: false });
  const hi = evaluate(r, { highConfidenceOnly: true, includeNonPersons: false });
  console.log(JSON.stringify({ symbol: r.token.symbol, launchpad: r.token.launchpad, ms: r.durationMs, coverage: r.coverage, metrics: e.metrics, highOnly: hi.metrics.realTop10 }, null, 1));
  for (const g of r.groups) console.log(g.id, g.confidence, g.members.length, g.evidence.text);
  for (const en of e.entities.slice(0, 5)) console.log(en.id, en.confidence, en.members.length, en.pct.toFixed(2), en.signals.join("+"), JSON.stringify(en.economics), en.behavior.state);
  console.log(e.summary.sentences.join(" "));
  const kinds: Record<string, number> = {}; for (const h of r.holders) kinds[h.kind] = (kinds[h.kind] || 0) + 1; console.log(kinds);
  console.log("calls", callTotals("coingecko"), callTotals("helius"));
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
