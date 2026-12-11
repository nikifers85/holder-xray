import { getDb, heliusCreditsToday } from "./db";
import { HELIUS_CREDITS } from "./solana";
import { HELIUS_DAILY_CAP, VISITOR_RESERVE } from "./caps";

// Daily Helius credit budget (free plan, key shared with other bots; December total <= 350k).
// Visitor scans come first: background jobs stop VISITOR_RESERVE credits below the cap, so at least
// that much is left each day for what visitors ask for (Addendum 9-dic §3).
export { HELIUS_DAILY_CAP, VISITOR_RESERVE };
export const PAUSED_NOTE = "funding trace paused: daily RPC budget reached";

export const heliusSpentToday = () => heliusCreditsToday(HELIUS_CREDITS);
export type Priority = "visitor" | "background";
/** Credits left today under the daily cap (visitor view). */
export const creditsLeftToday = () => Math.max(0, HELIUS_DAILY_CAP - heliusSpentToday());
/**
 * Tracing ranks 41-100 on request (Addendum 11-dic (e) §2). Measured 11 Dec on a new token (2,457 holders, empty
 * caches): the 40-wallet scan took 874 credits, the extension to 100 another 1,345; rounded up. The button is shown
 * only if at least 3,000 credits would be left after it.
 */
export const EXTEND_COST_CREDITS = 1_500;
export const EXTEND_MIN_LEFT = 3_000;

/**
 * Deep X-ray on request (Addendum 11-dic (e) §3, second point): launched or run again only if at least 3,000 credits
 * stay for scans after it. Cost: about 2-3k credits per token in the precompute (PROGRESS 9-dic); the upper end is used.
 */
export const DEEP_COST_CREDITS = 3_000;
export const DEEP_MIN_LEFT = 3_000;
export const DEEP_PAUSED_TEXT = "Deep X-ray is paused for today to keep scans available. It resets at 00:00 UTC.";
export const deepAffordable = () => creditsLeftToday() - DEEP_COST_CREDITS >= DEEP_MIN_LEFT;

/**
 * After the final outcome (Addendum 11-dic (e) §4): once the 7-day outcome is stored, the jobs' ceiling drops from
 * cap - reserve (6,000 in production) to 2,000 credits a day (the 47 tracked tokens need ~1,653 balance reads). A rule in the code; no Railway variable changes.
 */
export const JOBS_CAP_AFTER_FINAL = 2_000;
export const FINAL_HORIZON = "h7";
const G = globalThis as unknown as { __hxFinal?: { at: number; value: number | null } };
/** When the first 7-day outcome row was stored (ms), or null before that. Read at most once a minute. */
export function finalOutcomeAt(): number | null {
  if (G.__hxFinal && (G.__hxFinal.value !== null || Date.now() - G.__hxFinal.at < 60_000)) return G.__hxFinal.value;
  const row = getDb().prepare("SELECT MIN(taken_at) AS t FROM snapshots WHERE day = ? AND mint LIKE '%:outcome'").get(FINAL_HORIZON) as { t: number | null };
  G.__hxFinal = { at: Date.now(), value: row.t === null ? null : Number(row.t) };
  return G.__hxFinal.value;
}
export const backgroundLimit = () => (finalOutcomeAt() !== null ? Math.min(HELIUS_DAILY_CAP - VISITOR_RESERVE, JOBS_CAP_AFTER_FINAL) : HELIUS_DAILY_CAP - VISITOR_RESERVE);

export function canSpend(priority: Priority): boolean {
  const limit = priority === "visitor" ? HELIUS_DAILY_CAP : backgroundLimit();
  return heliusSpentToday() < limit;
}
