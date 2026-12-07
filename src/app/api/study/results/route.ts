import { cachedStudy } from "@/lib/analysis";

export const dynamic = "force-dynamic";

// Study results as JSON (derived numbers only). Updates itself as daily data accumulates.
export async function GET() {
  return Response.json({ ...cachedStudy(), attribution: { text: "Data by Coingecko API", url: "https://www.coingecko.com/en/api/" } }, { headers: { "cache-control": "public, max-age=300" } });
}
