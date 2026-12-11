import { callTotals } from "@/lib/db";
import { rpcMode } from "@/lib/solana";
import { loadCohortFile } from "@/lib/study";

export const dynamic = "force-dynamic";

export async function GET() {
  // No wait for the page warm-up (Addendum 11-dic (e) §0): measured full startup ~20 s in production (> 6 s), so
  // the server reports healthy as soon as it listens and src/instrumentation.ts paints / and /report in the background.
  const g = globalThis as unknown as { __hxPagesWarm?: boolean };
  const c = loadCohortFile();
  return Response.json({ ok: true, pagesWarm: !!g.__hxPagesWarm, rpc: rpcMode(), coingeckoCalls: callTotals("coingecko"), cohort: c ? { t0: c.t0, cohort: c.cohort.length, control: c.control.length } : null });
}
