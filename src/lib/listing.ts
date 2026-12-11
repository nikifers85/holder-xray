import { cacheGet, cacheSet, getDb } from "./db";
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
  /** Engine v1.2 linked share (in v1.2 every merging entity is joined by S1 or by two independent signals). */
  strongLinkedShare: number;
  strongEntities: number;
  generatedAt: number;
}

type ListCache = { key: string; rows: ListedReport[] };
const store = globalThis as unknown as { __hxListing?: ListCache | null };

/**
 * Every stored report with its headline numbers (default options). Evaluating them all takes ~3 s, so the list is
 * kept until a report is added or rescanned (fingerprint of the reports table), not for a fixed 2 minutes
 * (Addendum 11-dic (d) §2); it is shared by every bundled copy of this module and warmed at startup.
 */
export function listReports(): ListedReport[] {
  const f = getDb().prepare("SELECT COUNT(*) AS n, MAX(created_at) AS m, SUM(created_at) AS s FROM reports").get() as { n: number; m: number | null; s: number | null };
  const key = `${f.n}:${f.m ?? 0}:${f.s ?? 0}:${loadCohortFile()?.cohort?.length ?? 0}`;
  if (store.__hxListing && store.__hxListing.key === key) return store.__hxListing.rows;
  // After a restart: the copy stored in SQLite, if it was made from the same reports (11-dic (d) §2).
  try {
    const saved = cacheGet<ListCache>("listing:v1", true)?.value;
    if (saved && saved.key === key) {
      store.__hxListing = saved;
      return saved.rows;
    }
  } catch {
    /* recompute below */
  }
  const rows = getDb().prepare("SELECT json FROM reports").all() as { json: string }[];
  const cohort = new Set((loadCohortFile()?.cohort || []).map((e) => e.mint));
  const out: ListedReport[] = [];
  for (const r of rows) {
    try {
      const rep = JSON.parse(r.json) as Report;
      const ev = evaluate(rep, { highConfidenceOnly: false, includeNonPersons: false, engine: "v1.2" });
      const ax = holderAxis(rep, ev.entities);
      // Rankings: engine v1.2 entities (S1, or two independent signals; docs/AUDIT-v1.2.md).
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
  store.__hxListing = { key, rows: out };
  try {
    cacheSet("listing:v1", store.__hxListing, 30 * 864e5);
  } catch {
    /* only a slower first visit after the next restart */
  }
  return out;
}
