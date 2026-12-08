import "../env";
import { getDb } from "../../src/lib/db";
import { evaluate, type Report } from "../../src/lib/scan";
// S2/S3 on one baseline: DEX buys (CoinGecko PnL), who sent the token (CoinGecko wallet transfers),
// whether the sender is the wallet's own first SOL funder, and the S2/S3 groups the engine built.
for (const p of process.argv.slice(2)) {
  const row = getDb().prepare("SELECT json FROM snapshots WHERE mint LIKE ? AND day='t0'").get(`${p}%:baseline`) as { json: string };
  const r = JSON.parse(row.json) as Report;
  const ps = r.holders.filter((h) => h.kind === "person").slice(0, 40);
  let noPnl = 0, zeroBuys = 0, withIn = 0, senderIsFunder = 0, senderIsRelayHop = 0;
  const senders = new Set<string>();
  for (const h of ps) {
    if (!h.pnl) noPnl++; else if (!h.pnl.buys) zeroBuys++;
    const tin = r.evidence?.transfers.filter((t) => t.holder === h.address && t.direction === "in") || [];
    if (tin.length) withIn++;
    for (const t of tin) senders.add(t.counterparty);
    if (tin.some((t) => t.counterparty === h.funding?.funder)) senderIsFunder++;
    if (tin.some((t) => h.funding?.hops.includes(t.counterparty))) senderIsRelayHop++;
  }
  const ev = evaluate(r, { highConfidenceOnly: false, includeNonPersons: false, engine: "v1.1" });
  const g = (s: string) => ev.groupsUsed.filter((x) => x.signal === s && !x.id.startsWith("X-")).length;
  console.log(r.token.symbol, r.mint.slice(0, 6), { persons: ps.length, noPnlRecord: noPnl, zeroDexBuys: zeroBuys, receivedByTransfer: withIn, distinctSenders: senders.size, senderIsOwnFirstFunder: senderIsFunder, senderOnFundingPath: senderIsRelayHop, launchTrades: r.evidence?.launchTrades.length ?? null, S2: g("S2"), S3: g("S3"), evidenceSource: r.evidence?.source ?? "scan" });
}
