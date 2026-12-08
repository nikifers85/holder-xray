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
  /** Linked share counting only entities joined through relays or by >= 2 signals (hotfix 8-dic). */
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
      const ev = evaluate(rep, { highConfidenceOnly: false, includeNonPersons: false });
      const ax = holderAxis(rep, ev.entities);
      const by = new Map(rep.holders.map((h) => [h.address, h]));
      const strong = ev.entities.filter((e) => {
        if (e.members.length < 2) return false;
        if (e.signals.length >= 2) return true;
        // S1 through relays: every member's funding path went through at least one relay wallet.
        return e.signals.includes("S1") && e.members.every((m) => (by.get(m)?.funding?.hops.length || 0) >= 2);
      });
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
