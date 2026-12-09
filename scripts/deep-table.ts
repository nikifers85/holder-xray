import "./env";
import { deepTargets } from "../src/lib/deep";
// Prints the Deep X-ray precompute table from production (targets from the local database copy).
// Usage: DATA_DIR=<copy of the production database> npx tsx scripts/deep-table.ts
const BASE = process.env.PUBLIC_URL || "https://holder-xray.up.railway.app";
(async () => {
  const list = deepTargets(100);
  console.log("symbol | mint | holders@scan | on chain | sample | traced | linked | estimate [95%] | state | liq now | status");
  for (const m of list) {
    const d = await fetch(`${BASE}/api/deep/${m}`).then((r) => r.json());
    const rep = await fetch(`${BASE}/api/report/${m}`).then((r) => (r.ok ? r.json() : null));
    const res = d.result;
    const r = rep?.report;
    const now = rep?.since?.now;
    const p0 = r?.market.priceUsd;
    const dead = now ? (now.liquidityUsd ?? Infinity) < 5000 || (now.volume24hUsd ?? Infinity) < 1000 || (!!p0 && now.priceUsd !== null && now.priceUsd <= 0.1 * p0) : null;
    const shrank = res?.status === "done" && r?.market.holderCount && res.holdersOnChain < 0.5 * r.market.holderCount;
    const est = res?.estimate ? `${(res.estimate.share * 100).toFixed(0)}% [${(res.estimate.lo * 100).toFixed(0)}–${(res.estimate.hi * 100).toFixed(0)}]` : "n/a";
    console.log([
      r?.token.symbol ?? "?", m, r?.market.holderCount ?? "?", res ? res.holdersOnChain : "-", res ? res.sampled : "-", res ? res.traced : "-",
      res ? `${res.sharedWithTopEntities}+${res.sharedWithinSample}` : "-", res ? est : "pending",
      dead === null ? "?" : dead || shrank ? "dead/collapsed" : "alive", now ? Math.round(now.liquidityUsd ?? 0) : "?", res?.status ?? "pending",
    ].join(" | "));
  }
})();
