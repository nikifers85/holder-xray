import "../env";
import { getDb } from "../../src/lib/db";
import { rpc } from "../../src/lib/solana";
import type { Report } from "../../src/lib/scan";
// Oldest transactions of a few funded holders of one baseline vs their recorded first funding.
(async () => {
  const row = getDb().prepare("SELECT json FROM snapshots WHERE mint LIKE ? AND day='t0'").get(`${process.argv[2]}%:baseline`) as { json: string };
  const r = JSON.parse(row.json) as Report;
  const hs = r.holders.filter((h) => h.funding?.root === process.argv[3]).slice(0, Number(process.argv[4] || 4));
  for (const h of hs) {
    const sigs = await rpc<{ signature: string; blockTime: number; err: unknown }[]>("getSignaturesForAddress", [h.address, { limit: 1000 }]);
    const old = sigs.slice(-4).reverse();
    console.log(h.address.slice(0, 8), "n", sigs.length, "funding", h.funding!.signature.slice(0, 10), new Date(h.funding!.ts! * 1000).toISOString());
    for (const s of old) console.log("   ", s.signature.slice(0, 10), new Date(s.blockTime * 1000).toISOString(), s.err ? "ERR" : "");
  }
})();
