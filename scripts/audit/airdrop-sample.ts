import "../env";
import { getDb } from "../../src/lib/db";
import type { Report } from "../../src/lib/scan";
import { rng } from "../../src/lib/stats";
// A1 "airdrop to existing wallets?": for a seeded sample of holder wallets per token, the wallet's whole
// signature history (one getSignaturesForAddress page, 1 credit): first activity and activity before launch.
const HE = process.env.HELIUS_API_KEY!;
const TOKENS = process.argv.slice(2);
async function sigs(a: string): Promise<{ blockTime: number | null }[]> {
  const r = await fetch(`https://mainnet.helius-rpc.com/?api-key=${HE}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getSignaturesForAddress", params: [a, { limit: 1000 }] }) });
  const j = (await r.json()) as { result?: { blockTime: number | null }[] };
  return j.result || [];
}
(async () => {
  const out: unknown[] = [];
  for (const m of TOKENS) {
    const row = getDb().prepare("SELECT json FROM snapshots WHERE mint LIKE ? AND day = 't0'").get(`${m}%:baseline`) as { json: string };
    const r = JSON.parse(row.json) as Report;
    const persons = r.holders.filter((h) => h.kind === "person");
    const rand = rng(7);
    const sample = [...persons].sort(() => rand() - 0.5).slice(0, 5);
    const launch = r.facts.launchTs!;
    for (const h of sample) {
      const s = await sigs(h.address);
      const times = s.map((x) => x.blockTime).filter((t): t is number => t !== null);
      const first = times.length ? Math.min(...times) : null;
      const beforeLaunch = times.filter((t) => t < launch).length;
      out.push({ token: `${r.token.symbol} ${m}`, wallet: h.address.slice(0, 8), sigs: s.length, firstActivity: first ? new Date(first * 1000).toISOString().slice(0, 16) : null, funded: h.funding?.ts ? new Date(h.funding.ts * 1000).toISOString().slice(0, 16) : null, txsBeforeLaunch: beforeLaunch, launch: new Date(launch * 1000).toISOString().slice(0, 16) });
      await new Promise((res) => setTimeout(res, 250));
    }
  }
  console.log(JSON.stringify(out));
})();
