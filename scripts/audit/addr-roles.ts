import "../env";
import { getDb, kvGet } from "../../src/lib/db";
import { evaluate, type Report } from "../../src/lib/scan";
// Every role an address plays in the stored reports: holder, funder, relay, root, root's funder, S2 sender.
const a = process.argv[2];
const seen = new Set<string>();
for (const sql of ["SELECT json FROM snapshots WHERE mint LIKE '%:baseline' AND day='t0'", "SELECT json FROM reports"])
  for (const { json } of getDb().prepare(sql).all() as { json: string }[]) {
    const r = JSON.parse(json) as Report;
    if (seen.has(r.mint)) continue;
    seen.add(r.mint);
    const roles: string[] = [];
    if (r.holders.some((h) => h.address === a)) roles.push("holder");
    const fund = r.holders.filter((h) => h.funding?.funder === a).length, root = r.holders.filter((h) => h.funding?.root === a).length;
    const relay = r.holders.filter((h) => h.funding && h.funding.hops.slice(1).includes(a) && h.funding.root !== a).length;
    const upOf = r.holders.filter((h) => h.funding && kvGet<{ funder: string }>("wallet_funding", h.funding.root)?.funder === a).length;
    const s2 = r.evidence?.transfers.filter((t) => t.counterparty === a && t.direction === "in").length || 0;
    if (fund) roles.push(`direct funder x${fund}`); if (root) roles.push(`root x${root}`); if (relay) roles.push(`relay x${relay}`); if (upOf) roles.push(`funded the root of x${upOf}`); if (s2) roles.push(`sent token to x${s2}`);
    if (roles.length) {
      const ev = evaluate(r, { highConfidenceOnly: false, includeNonPersons: false });
      console.log(r.token.symbol, r.mint.slice(0, 6), roles.join(", "), "| entities", ev.entities.filter((e) => e.members.length >= 2).map((e) => `${e.members.length}:${e.signals.join("+")}`).join(" "));
    }
  }
