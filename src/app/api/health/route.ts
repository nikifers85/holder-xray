import { callTotals } from "@/lib/db";
import { rpcMode } from "@/lib/solana";
import { loadCohortFile } from "@/lib/study";

export const dynamic = "force-dynamic";

export async function GET() {
  // 503 until the startup has rendered / and /report once (src/instrumentation.ts); never longer than 90 s.
  const g = globalThis as unknown as { __hxPagesWarm?: boolean; __hxHealthFirst?: number };
  g.__hxHealthFirst ??= Date.now();
  if (!g.__hxPagesWarm && Date.now() - g.__hxHealthFirst < 90_000) return Response.json({ ok: false, warming: true }, { status: 503 });
  const c = loadCohortFile();
  return Response.json({ ok: true, rpc: rpcMode(), coingeckoCalls: callTotals("coingecko"), cohort: c ? { t0: c.t0, cohort: c.cohort.length, control: c.control.length } : null });
}
