// The report payload shared by the API (/api/report/{mint}) and the server-rendered page (/t/{mint}).
import { sinceScan } from "./since";
import { evaluate, type Report } from "./scan";
import { walletCoverage, SYNTHETIC_MIN_WALLETS } from "./analysis";
import { operatorForMint } from "./operators";
import type { EngineVersion } from "./scan";
import { annotationOf, isService } from "./engine/v11";
import { registryFunderLinks } from "./registryLinks";

export interface ReportOpts { highConfidenceOnly: boolean; includeNonPersons: boolean; engine?: EngineVersion }

/** Second axis: independent holders. Share of top-40 person wallets inside multi-wallet entities. */
export function holderAxis(report: Report, entities: { members: string[] }[]) {
  const persons = new Set(report.holders.filter((h) => h.kind === "person").map((h) => h.address));
  const multi = entities.filter((e) => e.members.length >= 2);
  const linked = new Set(multi.flatMap((e) => e.members).filter((m) => persons.has(m)));
  const largest = Math.max(0, ...multi.map((e) => e.members.filter((m) => persons.has(m)).length));
  // Independent-looking wallets: persons not in any multi-wallet entity, plus one per entity.
  const independent = persons.size - linked.size + multi.filter((e) => e.members.some((m) => persons.has(m))).length;
  return {
    personWallets: persons.size,
    linkedWallets: linked.size,
    linkedShare: persons.size ? linked.size / persons.size : 0,
    largestEntityWallets: largest,
    independentAtMost: independent,
    synthetic: largest >= SYNTHETIC_MIN_WALLETS,
    coverage: walletCoverage(report),
  };
}

export function reportPayload(report: Report, optsIn: ReportOpts) {
  // Product pages use engine v1.2 (8-dic, frozen); v1 (registered for the study) on request.
  const opts: ReportOpts = { ...optsIn, engine: optsIn.engine || "v1.2" };
  const ev = evaluate(report, opts);
  // Raw evidence and behaviour inputs stay server-side; the page and API get derived data.
  const { behaviorInputs: _b, evidence: _e, ...publicReport } = report;
  void _b;
  void _e;
  const groupsUsed = ev.groupsUsed.map((g) => ({ ...g, evidence: { ...g.evidence, accounts: [...new Set(g.evidence.accounts)] } }));
  // Cross-token operator (v1.2, exploratory): attached to the token's synthetic base, default options only.
  const operators: Record<string, { id: string; otherTokens: number }> = {};
  if (opts.engine === "v1.2" && !opts.highConfidenceOnly && !opts.includeNonPersons) {
    const op = operatorForMint(report.mint);
    const ent = op?.tokens.find((t) => t.mint === report.mint);
    if (op && ent) operators[ent.entityId] = { id: op.id, otherTokens: op.tokens.length - 1 };
  }
  // How each entity's wallets got the token: DEX buys per CoinGecko PnL vs token transfers (wallet transfer history).
  const by = new Map(report.holders.map((h) => [h.address, h]));
  const arrivals: Record<string, { wallets: number; noDexBuys: number; byTransfer: number; senders: number; senderIsOwnFunder: number }> = {};
  for (const e of ev.entities) {
    const tin = (m: string) => report.evidence?.transfers.filter((t) => t.holder === m && t.direction === "in") || [];
    const senders = new Set(e.members.flatMap((m) => tin(m).map((t) => t.counterparty)));
    arrivals[e.id] = {
      wallets: e.members.length,
      noDexBuys: e.members.filter((m) => !by.get(m)?.pnl?.buys).length,
      byTransfer: e.members.filter((m) => tin(m).length > 0).length,
      senders: senders.size,
      senderIsOwnFunder: e.members.filter((m) => { const f = by.get(m)?.funding; return !!f && tin(m).some((t) => f.hops.includes(t.counterparty)); }).length,
    };
  }
  // Corroboration from CoinGecko data the link rules do not use: identical balances (within +-1 % of the
  // entity's modal balance) next to the token-sender-is-own-funder count in arrivals.
  const corroboration: Record<string, { sameBalance: number; balance: number }> = {};
  for (const e of ev.entities) {
    const xs = e.members.map((m) => by.get(m)?.amount || 0).filter((x) => x > 0);
    let best = 0, at = 0;
    for (const b of xs) { const c = xs.filter((x) => Math.abs(x - b) <= 0.01 * b).length; if (c > best) { best = c; at = b; } }
    corroboration[e.id] = { sameBalance: best, balance: at };
  }
  const since = opts.engine !== "v1" ? sinceScan(report, ev.entities) : null;
  // Inferred registry notes (no engine effect): holder wallets or funding hops that carry one.
  const annotations: { address: string; label: string; holders: number }[] = [];
  const seen = new Map<string, number>();
  for (const h of report.holders) for (const a of new Set([h.address, ...(h.funding?.hops || [])])) if (annotationOf(a)) seen.set(a, (seen.get(a) || 0) + 1);
  for (const [address, holders] of seen) annotations.push({ address, label: annotationOf(address)!.label, holders });
  // Display-only weak links from a registry wallet that is itself a top holder (12-dic §1.4): never passed to the engine.
  const registryLinks = opts.engine !== "v1" ? registryFunderLinks(report.holders) : [];
  // One coverage definition on the page (12-dic §1.3): the engine's "Coverage: n of m holder wallets traced" sentence counts
  // the engine's own person set; it is restated with the study's definition, like the card and the line under the axis.
  const summary = { ...ev.summary, sentences: ev.summary.sentences.map((x) => (x.startsWith("Coverage: ") ? coverageSentence(report, ev.metrics.analyzedPct, opts.engine!) : x)) };
  return { report: publicReport, options: opts, ...ev, summary, groupsUsed, registryLinks, arrivals, corroboration, since, annotations, axis: holderAxis(report, ev.entities), coverageEngine: coverageBreakdown(report, opts.engine!), operators };
}

/**
 * The token page's one coverage definition (Addendum 12-dic §1.3), the study's: person wallets = holder wallets that
 * are people at scan time (the denominator of the linked share and of "synthetic"); covered = first SOL funder found
 * (walletCoverage, PREREG change 7-dic). The split says what the product engine can do with each covered wallet:
 * traced to a wallet funder (a link is possible), funded through an exchange or service (no link possible), or the
 * wallet is itself in the service registry (treated as a service, never merged). Display only: no metric changes.
 */
export function coverageBreakdown(report: Report, engine: EngineVersion) {
  const cov = walletCoverage(report);
  const persons = report.holders.filter((h) => h.kind === "person");
  const nonPerson = new Set(evaluatedNonPersons(report, engine));
  let traced = 0, unknown = 0, service = 0, np = 0;
  for (const h of persons) {
    if (h.fundingStatus !== "found" || !h.funding) unknown++;
    else if (nonPerson.has(h.address)) np++;
    else if (h.funding.rootKind !== "wallet" || (engine !== "v1" && h.funding.hops.some((a) => isService(a)))) service++;
    else traced++;
  }
  return { total: persons.length, found: cov.traced + cov.fundedByService, coverage: cov.coverage, traced, unknown, service, nonPerson: np };
}

/** The engine's own coverage sentence, restated with the page's one definition (same numbers as coverageBreakdown). */
export function coverageSentence(report: Report, analyzedPct: number, engine: EngineVersion): string {
  const c = coverageBreakdown(report, engine);
  return `Coverage: first funder found for ${c.found} of ${c.total} person wallets (${Math.round(c.coverage * 100)}%), covering ${analyzedPct.toFixed(1)}% of the supply.`;
}

function evaluatedNonPersons(report: Report, engine: EngineVersion): string[] {
  if (engine === "v1") return [];
  return report.holders.filter((h) => h.kind === "person" && isService(h.address)).map((h) => h.address);
}
export type ReportPayload = ReturnType<typeof reportPayload>;
