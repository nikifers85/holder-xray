import "../env";
import { getDb } from "../../src/lib/db";
import type { Report } from "../../src/lib/scan";
import { evaluate } from "../../src/lib/scan";
// Audit overview of pinned baseline reports (no post-T0 price data is read).
const rows = getDb().prepare("SELECT mint, json FROM snapshots WHERE mint LIKE '%:baseline'").all() as { mint: string; json: string }[];
const out = [];
for (const r of rows) {
  const rep = JSON.parse(r.json) as Report;
  const ev = evaluate(rep, { highConfidenceOnly: false, includeNonPersons: false });
  const persons = rep.holders.filter((h) => h.kind === "person");
  const st = { found: 0, unknown: 0, unavailable: 0, service: 0 };
  for (const h of persons) { st[h.fundingStatus]++; if (h.funding?.rootKind === "service") st.service++; }
  const amts = persons.map((h) => h.amount);
  const mode = [...amts.reduce((m, a) => m.set(a, (m.get(a) || 0) + 1), new Map<number, number>())].sort((a, b) => b[1] - a[1])[0];
  const roots = new Map<string, number>();
  for (const h of persons) if (h.funding) roots.set(h.funding.root, (roots.get(h.funding.root) || 0) + 1);
  const topRoot = [...roots].sort((a, b) => b[1] - a[1])[0];
  out.push({
    sym: rep.token.symbol, mint: rep.mint.slice(0, 6), pad: rep.token.launchpad, holders: rep.market.holderCount, persons: persons.length,
    st: `${st.found}/${st.unknown}/${st.unavailable}/svc${st.service}`, sameAmt: mode ? `${mode[1]}x${(persons.find((h) => h.amount === mode[0])?.pct ?? 0).toFixed(3)}%` : "",
    naive: ev.metrics.naiveTop10, real: ev.metrics.realTop10, hidden: ev.metrics.hiddenConcentration,
    ents: ev.entities.map((e) => `${e.members.length}w/${e.pct.toFixed(2)}%/${e.signals.join("")}`).join(" "),
    groups: rep.groups.map((g) => `${g.signal}:${g.members.length}${g.confidence[0]}`).join(" "),
    topRoot: topRoot ? `${topRoot[0].slice(0, 6)}×${topRoot[1]}` : "", facts: `${rep.facts.transfers}t/${rep.facts.launchTrades}l/${rep.facts.walletTrades}w`,
  });
}
console.table(out.sort((a, b) => a.sym.localeCompare(b.sym)));
