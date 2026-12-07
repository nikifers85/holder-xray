import "./env";
import { scanToken } from "../src/lib/scan";
import { getDb, heliusCreditsToday, callTotals } from "../src/lib/db";
import { HELIUS_CREDITS } from "../src/lib/solana";
// Usage: npx tsx scripts/cost.ts <mint> [40|100] — scan cost in CoinGecko calls and Helius credits.
async function main() {
  const before = { h: heliusCreditsToday(HELIUS_CREDITS), cg: callTotals("coingecko").total };
  const r = await scanToken(process.argv[2], () => {}, { maxHolders: Number(process.argv[3] || 40) as 40 | 100 });
  console.log(r.token.symbol, "holders", r.holders.length, "ms", r.durationMs, "helius credits", heliusCreditsToday(HELIUS_CREDITS) - before.h, "cg calls", callTotals("coingecko").total - before.cg);
  console.log(getDb().prepare("SELECT endpoint, SUM(calls) n FROM api_calls WHERE provider='helius' GROUP BY endpoint").all());
  process.exit(0);
}
main();
