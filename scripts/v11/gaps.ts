import "../env";
import fs from "node:fs";
import { getDb } from "../../src/lib/db";
import { rpc } from "../../src/lib/solana";
import type { Report } from "../../src/lib/scan";
// For wallets flagged "not new": seconds between their first transaction and their first SOL funding.
(async () => {
  const fa = JSON.parse(fs.readFileSync("data/v11/first-activity.json", "utf8")) as { wallets: Record<string, boolean | null> };
  const fund = new Map<string, number>();
  for (const { json } of getDb().prepare("SELECT json FROM snapshots WHERE mint LIKE '%:baseline' AND day='t0' UNION ALL SELECT json FROM reports").all() as { json: string }[])
    for (const h of (JSON.parse(json) as Report).holders) if (h.funding?.ts) fund.set(h.address, h.funding.ts);
  const out: Record<string, number | null> = {};
  for (const [w, v] of Object.entries(fa.wallets)) {
    if (v !== false) continue;
    const r = await rpc<{ data: { blockTime: number }[] }>("getTransactionsForAddress", [w, { transactionDetails: "signatures", sortOrder: "asc", limit: 1 }]);
    const t = r.data[0]?.blockTime, f = fund.get(w);
    out[w] = t && f ? f - t : null;
  }
  fs.writeFileSync(process.argv[2], JSON.stringify(out));
  const g = Object.values(out).filter((x): x is number => x !== null).sort((a, b) => a - b);
  const b = (lo: number, hi: number) => g.filter((x) => x >= lo && x < hi).length;
  console.log("n", g.length, "<0", b(-1e12, 0), "0-1m", b(0, 60), "1m-1h", b(60, 3600), "1h-24h", b(3600, 86400), "1-7d", b(86400, 7 * 86400), ">7d", b(7 * 86400, 1e12));
})();
