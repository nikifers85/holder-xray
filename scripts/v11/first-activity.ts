import "../env";
import fs from "node:fs";
import { getDb } from "../../src/lib/db";
import { rpc } from "../../src/lib/solana";
import type { Report } from "../../src/lib/scan";
// Engine v1.1 "new wallet" property: was the wallet's first SOL funding also its first transaction?
// Only for wallets whose S1 link is a direct funding shared with another holder of the same token.
// getSignaturesForAddress (1 credit) when the history fits in 1,000 signatures, else the oldest
// signature from getTransactionsForAddress. Writes data/v11/first-activity.json (booleans only).
const reg = JSON.parse(fs.readFileSync("data/services.json", "utf8")) as { services: { address: string }[] };
const svc = new Set(reg.services.map((s) => s.address));
const OUT = "data/v11/first-activity.json";
const prev: Record<string, boolean | null> = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")).wallets : {};
const need = new Map<string, string>();
for (const sql of ["SELECT json FROM snapshots WHERE mint LIKE '%:baseline' AND day='t0'", "SELECT json FROM reports"])
  for (const { json } of getDb().prepare(sql).all() as { json: string }[]) {
    const r = JSON.parse(json) as Report;
    const byRoot = new Map<string, string[]>();
    for (const h of r.holders) {
      const f = h.funding;
      if (h.kind !== "person" || !f || f.rootKind !== "wallet" || f.hops.length !== 1 || svc.has(f.funder)) continue;
      byRoot.set(f.funder, [...(byRoot.get(f.funder) || []), h.address]);
    }
    for (const ws of byRoot.values()) if (ws.length >= 2) for (const w of ws) { const h = r.holders.find((x) => x.address === w)!; need.set(w, h.funding!.signature); }
  }
(async () => {
  const todo = [...need].filter(([w]) => !(w in prev));
  console.log("wallets", need.size, "to look up", todo.length);
  let i = 0;
  for (const [w, fundingSig] of todo) {
    try {
      const sigs = await rpc<{ signature: string }[]>("getSignaturesForAddress", [w, { limit: 1000 }]);
      let oldest: string | null = sigs.length && sigs.length < 1000 ? sigs[sigs.length - 1].signature : null;
      if (!oldest && sigs.length >= 1000) {
        const r = await rpc<{ data: { signature: string }[] }>("getTransactionsForAddress", [w, { transactionDetails: "signatures", sortOrder: "asc", limit: 1 }]);
        oldest = r.data[0]?.signature ?? null;
      }
      prev[w] = oldest === null ? null : oldest === fundingSig;
    } catch {
      prev[w] = null;
    }
    if (++i % 100 === 0) { fs.writeFileSync(OUT, JSON.stringify({ rule: "true when the wallet's first SOL funding was its first transaction", wallets: prev })); console.log(i); }
  }
  fs.writeFileSync(OUT, JSON.stringify({ rule: "true when the wallet's first SOL funding was its first transaction", wallets: prev }));
  const v = Object.values(prev);
  console.log("new", v.filter((x) => x === true).length, "not new", v.filter((x) => x === false).length, "unknown", v.filter((x) => x === null).length);
})();
