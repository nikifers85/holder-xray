import "../env";
import { getDb, kvGet } from "../../src/lib/db";
import { exposureAsOf, tokenFamilies, walletCoverage } from "../../src/lib/analysis";
import type { Report } from "../../src/lib/scan";
import { EXCHANGES } from "../../src/lib/services";
// A1 audit data from a copy of the production database (no API calls, no post-T0 prices).
const T0 = Date.parse("2026-12-07T10:53:55.877Z");
const reps = (getDb().prepare("SELECT json FROM snapshots WHERE mint LIKE '%:baseline' AND day='t0'").all() as { json: string }[]).map((r) => JSON.parse(r.json) as Report);
const fam = tokenFamilies(reps, T0);
type Prof = { kind: string; sigs: number; spanDays: number | null; firstTs: number | null };
const prof = (a: string) => kvGet<Prof>("address_kind", a);
const fund = (a: string) => kvGet<{ status: string; funder?: string; ts?: number | null; lamports?: number; reason?: string }>("wallet_funding", a);
const iso = (t: number | null | undefined) => (t ? new Date(t * 1000).toISOString().slice(0, 16).replace("T", " ") : "?");
const rootTokens = new Map<string, Set<string>>();
const walletTokens = new Map<string, Set<string>>();
for (const r of reps) for (const h of r.holders) if (h.kind === "person") {
  walletTokens.set(h.address, (walletTokens.get(h.address) || new Set()).add(r.token.symbol + " " + r.mint.slice(0, 4)));
  if (h.funding) rootTokens.set(h.funding.root, (rootTokens.get(h.funding.root) || new Set()).add(r.token.symbol + " " + r.mint.slice(0, 4)));
}
const out: Record<string, unknown>[] = [];
for (const r of reps.sort((a, b) => (fam.get(a.mint) || "").localeCompare(fam.get(b.mint) || "", undefined, { numeric: true }))) {
  const ex = exposureAsOf(r, T0);
  const persons = r.holders.filter((h) => h.kind === "person");
  const cov = walletCoverage(r);
  const amts = new Map<number, number>();
  for (const h of persons) amts.set(h.amount, (amts.get(h.amount) || 0) + 1);
  const [modeAmt, modeN] = [...amts].sort((a, b) => b[1] - a[1])[0];
  const ev = r.evidence!;
  const inT = ev.transfers.filter((t) => t.direction === "in");
  const recv = new Set(inT.map((t) => t.holder));
  const senders = new Set(inT.map((t) => t.counterparty));
  const buyers = new Set((r.behaviorInputs?.walletTrades || []).filter((t) => t.kind === "buy").map((t) => t.wallet));
  const launchBuyers = new Set(ev.launchTrades.filter((t) => t.kind === "buy").map((t) => t.wallet));
  const holdersInLaunch = persons.filter((h) => launchBuyers.has(h.address)).length;
  // first-minute of in-transfers
  const minutes = new Map<string, number>();
  for (const t of inT) { const k = iso(t.ts); minutes.set(k, (minutes.get(k) || 0) + 1); }
  const topMinute = [...minutes].sort((a, b) => b[1] - a[1])[0];
  // funding diagnosis for people not in a multi-wallet entity
  const inEntity = new Set(ex.entities.filter((e) => e.members.length >= 2).flatMap((e) => e.members));
  const reasons = new Map<string, number>();
  const gaps: number[] = [];
  for (const h of persons) {
    if (inEntity.has(h.address)) continue;
    let why: string;
    const f = h.funding;
    if (!f) why = h.fundingNote?.includes("Transaction version") ? "funder unknown: RPC tx-version error (fixed, retraced)" : `funder unknown: ${h.fundingNote || h.fundingStatus}`;
    else if (f.rootKind === "service") why = `root marked service: ${f.rootNote}`;
    else if (f.hops.length >= 3) why = "unique root after 2 relays (hop limit reached)";
    else if (f.hops.length === 2) why = "unique root after 1 relay";
    else {
      const p = prof(f.funder);
      const gap = p?.firstTs && f.ts ? f.ts - p.firstTs : null;
      if (gap !== null) gaps.push(gap);
      why = gap === null ? "unique direct funder (funder history > 1000 txs, no relay pre-check)" : gap > 600 ? "unique direct funder: not a relay (funder active > 10 min before)" : "unique direct funder: relay pre-check passed but forwarding < 90 %";
    }
    reasons.set(why, (reasons.get(why) || 0) + 1);
  }
  const ents = ex.entities.filter((e) => e.members.length >= 2).map((e) => {
    const hs = persons.filter((h) => e.members.includes(h.address));
    const root = hs[0]?.funding?.root || "?";
    const p = prof(root);
    const up = fund(root);
    const ts = hs.map((h) => h.funding?.ts).filter((t): t is number => !!t).sort();
    return {
      wallets: e.members.length, pct: e.pct, root, rootProfile: p ? `${p.kind}, ${p.sigs} sigs${p.sigs >= 1000 ? "+" : ""}, span ${p.spanDays?.toFixed(1)} d` : "not profiled",
      rootFundedBy: up?.status === "found" ? `${up.funder}${EXCHANGES[up.funder!] ? ` (${EXCHANGES[up.funder!]})` : ""} at ${iso(up.ts)}` : up ? `unknown (${up.reason})` : "not looked up",
      relays: hs.filter((h) => (h.funding?.hops.length || 0) > 1).length, hopsMax: Math.max(...hs.map((h) => h.funding?.hops.length || 0)),
      fundingWindow: ts.length ? `${iso(ts[0])} → ${iso(ts[ts.length - 1])}` : "?", lamportsEach: [...new Set(hs.map((h) => h.funding?.lamports))].slice(0, 3),
      rootInOtherTokens: [...(rootTokens.get(root) || [])].filter((x) => x !== r.token.symbol + " " + r.mint.slice(0, 4)),
    };
  });
  const sharedWallets = persons.filter((h) => (walletTokens.get(h.address)?.size || 0) > 1).length;
  out.push({
    family: fam.get(r.mint), symbol: r.token.symbol, mint: r.mint, holders: r.market.holderCount, persons: persons.length, coverage: cov,
    naive: ex.metrics.naiveTop10, real: ex.metrics.realTop10, hidden: ex.metrics.hiddenConcentration,
    identical: `${modeN}/${persons.length} wallets hold exactly ${modeAmt} (${(persons.find((h) => h.amount === modeAmt)!.pct).toFixed(3)}% each)`,
    arrival: `${recv.size}/${persons.length} received the token by transfer from ${senders.size} distinct senders; ${persons.filter((h) => buyers.has(h.address)).length} have a buy trade; busiest minute ${topMinute?.[0]} (${topMinute?.[1]} transfers)`,
    launch: `${holdersInLaunch} holders among ${launchBuyers.size} launch-window buyers`,
    sharedWalletsWithOtherTokens: sharedWallets, entities: ents, unlinkedReasons: Object.fromEntries(reasons), medianFunderGapMin: gaps.length ? Math.round(gaps.sort((a, b) => a - b)[gaps.length >> 1] / 60) : null,
  });
}
console.log(JSON.stringify(out, null, 1));
