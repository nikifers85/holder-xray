import { callTotals } from "@/lib/db";
import { rpcMode } from "@/lib/solana";
import { loadCohortFile } from "@/lib/study";

export const dynamic = "force-dynamic";

export async function GET() {
  const c = loadCohortFile();
  return Response.json({ ok: true, rpc: rpcMode(), coingeckoCalls: callTotals("coingecko"), cohort: c ? { t0: c.t0, cohort: c.cohort.length, control: c.control.length } : null });
}
