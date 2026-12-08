import { getDb } from "./db";
import { evaluate, type Report } from "./scan";
import { holderAxis } from "./payload";
import { loadCohortFile } from "./study";

export interface ListedReport {
  mint: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
  naive: number;
  real: number;
  hidden: number;
  largestWallets: number;
  linkedShare: number;
  synthetic: boolean;
  inCohort: boolean;
  /** Engine v1.1 linked share counting only entities joined by S1 or by >= 2 signals. */
  strongLinkedShare: number;
  strongEntities: number;
  generatedAt: number;
}

let cache: { at: number; rows: ListedReport[] } | null = null;

/** Every stored report with its headline numbers (default options), cached for 2 minutes. */
export function listReports(): ListedReport[] {
  if (cache && Date.now() - cache.at < 120_000) return cache.rows;
  const rows = getDb().prepare("SELECT json FROM reports").all() as { json: string }[];
  const cohort = new Set((loadCohortFile()?.cohort || []).map((e) => e.mint));
  const out: ListedReport[] = [];
  for (const r of rows) {
    try {
      const rep = JSON.parse(r.json) as Report;
      const ev = evaluate(rep, { highConfidenceOnly: false, includeNonPersons: false, engine: "v1.1" });
      const ax = holderAxis(rep, ev.entities);
      // Rankings: entities joined by a v1.1 S1 link (manual precision 1.00 for relays and for direct
      // funding of new wallets) or by >= 2 signals. S2-only and S3-only entities are not ranked (0.60-0.70
      // and 0.07 in the v1.1 re-audit, docs/AUDIT-v1.1.md).
      const strong = ev.entities.filter((e) => e.members.length >= 2 && (e.signals.includes("S1") || e.signals.length >= 2));
      const sx = holderAxis(rep, strong);
      out.push({
        mint: rep.mint, symbol: rep.token.symbol, name: rep.token.name, imageUrl: rep.token.imageUrl,
        naive: ev.metrics.naiveTop10, real: ev.metrics.realTop10, hidden: ev.metrics.hiddenConcentration,
        largestWallets: ev.metrics.largestEntity?.wallets ?? 1, linkedShare: ax.linkedShare, synthetic: ax.synthetic, inCohort: cohort.has(rep.mint), strongLinkedShare: sx.linkedShare, strongEntities: strong.length, generatedAt: rep.generatedAt,
      });
    } catch {
      /* skip unreadable rows */
    }
  }
  cache = { at: Date.now(), rows: out };
  return out;
}
