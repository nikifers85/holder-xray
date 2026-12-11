// Computed values kept in SQLite across restarts (Addendum 11-dic (d) §2, (e) §1). Every stored value carries the
// fingerprint of the data it was computed from; it is served only while that fingerprint is still current, so a
// stored value older than the latest snapshot or outcome is never served.
import { cacheGet, cacheSet, getDb } from "./db";
import { STUDY_DRY_RUN } from "./dryRun";

const TTL = 30 * 864e5;
const PREFIX = "stored:";

/** Every snapshot and outcome row: changes when one is added or rewritten (indexed, no JSON read). */
export function snapshotFingerprint(): string {
  const r = getDb().prepare("SELECT COUNT(*) AS n, MAX(taken_at) AS t FROM snapshots").get() as { n: number; t: number | null };
  return `${r.n}:${r.t ?? 0}${STUDY_DRY_RUN ? `:dry${process.env.HX_DRY_SLOT ?? ""}` : ""}`;
}

/** Daily rows only (token snapshots and per-day companions): changes when the day's snapshot enters, not with time. */
export function dailyFingerprint(): string {
  const r = getDb().prepare("SELECT COUNT(*) AS n, MAX(day) AS d FROM snapshots WHERE day GLOB '[0-9][0-9][0-9][0-9]-*'").get() as { n: number; d: string | null };
  const deep = getDb().prepare("SELECT COUNT(*) AS n, MAX(fetched_at) AS t FROM http_cache WHERE key >= 'deep:v1:' AND key < 'deep:v1;'").get() as { n: number; t: number | null };
  return `${r.n}:${r.d ?? ""}:deep${deep.n}:${deep.t ?? 0}${STUDY_DRY_RUN ? ":dry" : ""}`;
}

export function readStored<T>(name: string, key: string): T | null {
  try {
    const e = cacheGet<{ key: string; value: T }>(PREFIX + name, true)?.value;
    return e && e.key === key ? e.value : null;
  } catch {
    return null;
  }
}

export function writeStored(name: string, key: string, value: unknown): void {
  try {
    cacheSet(PREFIX + name, { key, value }, TTL);
  } catch {
    /* a failed write only costs a slower first visit after the next restart */
  }
}
