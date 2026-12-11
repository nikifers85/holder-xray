// Dress-rehearsal switches (Addenda 9-dic, 11-dic, 11-dic (b) §A.2–A.3). They exist only for a local copy of the
// production database: STUDY_DRY_RUN=1 puts the latest stored horizon in the 7-day slot, marks every surface
// "DRY RUN · NOT REAL RESULTS" and keeps the process offline (no CoinGecko, no Solana RPC: cache only).
// Where the study runs for real they are ignored: in a Railway container or with RUN_JOBS=1 the switch is
// refused and an error line is written to the log.

export const DRY_RUN_MARK = "DRY RUN · NOT REAL RESULTS";

type Env = Record<string, string | undefined>;
/** True in the production container (Railway sets RAILWAY_* variables) or wherever the study jobs run. */
export function isProductionEnv(env: Env): boolean {
  return !!(env.RAILWAY_ENVIRONMENT_ID || env.RAILWAY_PROJECT_ID || env.RAILWAY_SERVICE_ID || env.RAILWAY_ENVIRONMENT) || env.RUN_JOBS === "1";
}
/** Whether the dry-run switch takes effect, and the error to log when it was asked for and refused. */
export function dryRunDecision(env: Env): { on: boolean; error: string | null } {
  const asked = env.STUDY_DRY_RUN === "1" || !!env.HX_FAKE_NOW;
  if (!asked) return { on: false, error: null };
  if (isProductionEnv(env)) return { on: false, error: "STUDY_DRY_RUN / HX_FAKE_NOW ignored: dress-rehearsal switches are refused in production (Railway container or RUN_JOBS=1)" };
  return { on: env.STUDY_DRY_RUN === "1", error: null };
}

const decision = dryRunDecision(process.env);
if (decision.error) {
  const g = globalThis as unknown as { __hxDryRunLogged?: boolean };
  if (!g.__hxDryRunLogged) {
    g.__hxDryRunLogged = true;
    console.error(`[dry-run] ${new Date().toISOString()} ERROR ${decision.error}`);
  }
}
export const STUDY_DRY_RUN = decision.on;
/** Dry run: never call CoinGecko or Solana RPC; serve what the copied database has. */
export const OFFLINE = STUDY_DRY_RUN;
