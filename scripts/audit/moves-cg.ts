import "../env";
import { getDb } from "../../src/lib/db";
import { cg } from "../../src/lib/coingecko";
import { rpc } from "../../src/lib/solana";
// Cross-check of -100 % entities with CoinGecko top_holders today (addresses and amounts only; no prices
// are read or printed) and with the members' latest transaction.
(async () => {
  for (const mint of process.argv.slice(2)) {
    const snap = JSON.parse((getDb().prepare("SELECT json FROM snapshots WHERE mint = ? ORDER BY day DESC LIMIT 1").get(`${mint}:entities`) as { json: string }).json);
    const members = new Set<string>(snap.entities.flatMap((e: { members: string[] }) => e.members));
    const th = await cg.topHolders(mint);
    const now = th.data.data.attributes.holders;
    const still = now.filter((h) => members.has(h.address)).length;
    const first = [...members][0];
    const sig = await rpc<{ signature: string; blockTime: number }[]>("getSignaturesForAddress", [first, { limit: 1 }]);
    console.log(mint.slice(0, 6), `members ${members.size}, in today's top 40: ${still}; top_holders updated ${th.data.data.attributes.last_updated_at}; latest tx of ${first.slice(0, 6)}: ${new Date((sig[0]?.blockTime ?? 0) * 1000).toISOString()}`);
  }
})();
