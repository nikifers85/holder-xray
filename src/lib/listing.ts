import { getDb } from "./db";
import { readStored, writeStored } from "./storedCache";
import { evaluate, type Report } from "./scan";
import { holderAxis } from "./payload";
import { loadCohortFile } from "./study";
import { baselineReport } from "./analysis";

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
  const saved = readStored<ListedReport[]>("listing", key);
  if (saved) {
    store.__hxListing = { key, rows: saved };
    return saved;
  }
  const rows = getDb().prepare("SELECT json FROM reports").all() as { json: string }[];
  const cohort = new Set((loadCohortFile()?.cohort || []).map((e) => e.mint));
  const out: ListedReport[] = [];
  for (const r of rows) {
    try {
      out.push(listed(JSON.parse(r.json) as Report, cohort));
    } catch {
      /* skip unreadable rows */
    }
  }
  store.__hxListing = { key, rows: out };
  writeStored("listing", key, out);
  return out;
}

/** Headline numbers of one report (default options, engine v1.2), as the listings show them. */
function listed(rep: Report, cohort: Set<string>): ListedReport {
  const ev = evaluate(rep, { highConfidenceOnly: false, includeNonPersons: false, engine: "v1.2" });
  const ax = holderAxis(rep, ev.entities);
  // Rankings: engine v1.2 entities (S1, or two independent signals; docs/AUDIT-v1.2.md).
  const strong = ev.entities.filter((e) => e.members.length >= 2 && (e.signals.includes("S1") || e.signals.length >= 2));
  const sx = holderAxis(rep, strong);
  return {
    mint: rep.mint, symbol: rep.token.symbol, name: rep.token.name, imageUrl: rep.token.imageUrl,
    naive: ev.metrics.naiveTop10, real: ev.metrics.realTop10, hidden: ev.metrics.hiddenConcentration,
    largestWallets: ev.metrics.largestEntity?.wallets ?? 1, linkedShare: ax.linkedShare, synthetic: ax.synthetic, inCohort: cohort.has(rep.mint), strongLinkedShare: sx.linkedShare, strongEntities: strong.length, generatedAt: rep.generatedAt,
  };
}

export interface StudyListing {
  /** Cohort and control tokens, each from its pinned baseline scan (never a later on-demand scan). */
  rows: ListedReport[];
  cohort: number;
  control: number;
  /** When the last baseline scan finished (ms). */
  finishedAt: number | null;
}

const studyStore = globalThis as unknown as { __hxStudyListing?: { key: string; value: StudyListing } | null };

/**
 * The study's tokens as the home page shows them (Addendum 12-dic §1.1): built only from the pinned baseline scans of
 * the frozen cohort and control group, so an on-demand scan (a new token, or a rescan of a study token) never changes
 * a study figure, list or ranking. Kept until a baseline row is added.
 */
export function studyListing(): StudyListing {
  const file = loadCohortFile();
  const f = getDb().prepare("SELECT COUNT(*) AS n, MAX(taken_at) AS m FROM snapshots WHERE day = 't0' AND mint LIKE '%:baseline'").get() as { n: number; m: number | null };
  const key = `${f.n}:${f.m ?? 0}:${file?.cohort?.length ?? 0}:${file?.control?.length ?? 0}`;
  if (studyStore.__hxStudyListing?.key === key) return studyStore.__hxStudyListing.value;
  const saved = readStored<StudyListing>("study-listing", key);
  if (saved) {
    studyStore.__hxStudyListing = { key, value: saved };
    return saved;
  }
  const cohort = new Set((file?.cohort || []).map((e) => e.mint));
  const rows: ListedReport[] = [];
  let nc = 0, nk = 0;
  for (const e of [...(file?.cohort || []), ...(file?.control || [])]) {
    const rep = baselineReport(e.mint);
    if (!rep) continue;
    try {
      rows.push(listed(rep, cohort));
      if (e.group === "cohort") nc++;
      else nk++;
    } catch {
      /* skip unreadable rows */
    }
  }
  const value: StudyListing = { rows, cohort: nc, control: nk, finishedAt: rows.length ? Math.max(...rows.map((r) => r.generatedAt)) : null };
  studyStore.__hxStudyListing = { key, value };
  writeStored("study-listing", key, value);
  return value;
}
