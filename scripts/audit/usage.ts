import "../env";
import { getDb } from "../../src/lib/db";
import { HELIUS_CREDITS } from "../../src/lib/solana";
const rows = getDb().prepare("SELECT provider, day, endpoint, calls FROM api_calls").all() as { provider: string; day: string; endpoint: string; calls: number }[];
const by = new Map<string, number>();
for (const r of rows) { const k = `${r.provider} ${r.day}`; by.set(k, (by.get(k) || 0) + Number(r.calls) * (r.provider === "helius" ? HELIUS_CREDITS[r.endpoint] ?? 1 : 1)); }
console.log([...by].sort().map(([k, v]) => `${k}: ${Math.round(v)}`).join("\n"));
