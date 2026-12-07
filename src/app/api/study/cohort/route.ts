import { loadCohortFile } from "@/lib/study";

export const dynamic = "force-dynamic";

// The frozen cohort (mints and a few derived T0 numbers), for auditability.
export async function GET() {
  const c = loadCohortFile();
  if (!c) return Response.json({ error: "cohort not frozen yet" }, { status: 404 });
  return Response.json(c);
}
