import { heliusCreditsToday } from "./db";
import { HELIUS_CREDITS } from "./solana";

// Daily Helius credit budget (free plan, key shared with other bots; December total <= 350k).
// Visitor scans come first: background jobs stop VISITOR_RESERVE credits below the cap, so at least
// that much is left each day for what visitors ask for (Addendum 9-dic §3).
export const HELIUS_DAILY_CAP = Number(process.env.HELIUS_DAILY_CREDIT_CAP || 80_000);
export const VISITOR_RESERVE = Number(process.env.HELIUS_VISITOR_RESERVE || 6_000);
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
export function canSpend(priority: Priority): boolean {
  const limit = priority === "visitor" ? HELIUS_DAILY_CAP : HELIUS_DAILY_CAP - VISITOR_RESERVE;
  return heliusSpentToday() < limit;
}
