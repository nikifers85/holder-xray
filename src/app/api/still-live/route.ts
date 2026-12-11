import { bestLiveExample, STILL_LIVE_SINCE_AT, stillLiveHistory } from "@/lib/deep";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

// Which token the home page's "Still live" row showed each day, rebuilt from the daily snapshots with the row's
// own rule (Addendum 11-dic §2.1), and the token it shows now.
export async function GET() {
  return json({ current: bestLiveExample(), rowLiveSince: STILL_LIVE_SINCE_AT, spans: stillLiveHistory(), attribution: { text: "Data by Coingecko API", url: "https://www.coingecko.com/en/api/" } }, 200, { "cache-control": "public, max-age=300" });
}
