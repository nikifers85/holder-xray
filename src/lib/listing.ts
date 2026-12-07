import { getDb } from "./db";
import { evaluate, type Report } from "./scan";
import { holderAxis } from "./payload";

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
  generatedAt: number;
}

let cache: { at: number; rows: ListedReport[] } | null = null;

/** Every stored report with its headline numbers (default options), cached for 2 minutes. */
export function listReports(): ListedReport[] {
  if (cache && Date.now() - cache.at < 120_000) return cache.rows;
  const rows = getDb().prepare("SELECT json FROM reports").all() as { json: string }[];
  const out: ListedReport[] = [];
  for (const r of rows) {
    try {
      const rep = JSON.parse(r.json) as Report;
      const ev = evaluate(rep, { highConfidenceOnly: false, includeNonPersons: false });
      const ax = holderAxis(rep, ev.entities);
      out.push({
        mint: rep.mint, symbol: rep.token.symbol, name: rep.token.name, imageUrl: rep.token.imageUrl,
        naive: ev.metrics.naiveTop10, real: ev.metrics.realTop10, hidden: ev.metrics.hiddenConcentration,
        largestWallets: ev.metrics.largestEntity?.wallets ?? 1, linkedShare: ax.linkedShare, synthetic: ax.synthetic, generatedAt: rep.generatedAt,
      });
    } catch {
      /* skip unreadable rows */
    }
  }
  cache = { at: Date.now(), rows: out };
  return out;
}
