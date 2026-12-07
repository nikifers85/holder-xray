import { getDb } from "@/lib/db";
import { loadCohortFile } from "@/lib/study";

export const dynamic = "force-dynamic";

export async function GET() {
  const d = getDb();
  const c = loadCohortFile();
  const jobs = d.prepare("SELECT job, day, status, detail, started_at, finished_at FROM job_runs ORDER BY started_at DESC LIMIT 20").all();
  const snaps = d.prepare("SELECT day, COUNT(*) AS n FROM snapshots WHERE mint NOT LIKE '%:entities' GROUP BY day ORDER BY day").all();
  const scanned = c ? [...c.cohort, ...c.control].filter((e) => d.prepare("SELECT 1 FROM reports WHERE mint = ?").get(e.mint)).length : 0;
  return Response.json({ frozen: !!c, t0: c?.t0 ?? null, tokens: c ? c.cohort.length + c.control.length : 0, baselineScans: scanned, snapshots: snaps, jobs });
}
