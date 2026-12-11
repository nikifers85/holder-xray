// Daily Helius credit cap and the share kept for visitors (production: 12,000 and 6,000, set in Railway).
// In a module of their own so the RPC layer can read them without importing budget.ts (which imports solana.ts).
export const HELIUS_DAILY_CAP = Number(process.env.HELIUS_DAILY_CREDIT_CAP || 80_000);
export const VISITOR_RESERVE = Number(process.env.HELIUS_VISITOR_RESERVE || 6_000);
