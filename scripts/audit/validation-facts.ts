// Facts for the manual review in docs/VALIDATION.md, read from the public production API (baseline view,
// engine v1.2). Usage: npx tsx scripts/audit/validation-facts.ts <mint prefix>...
import fs from "node:fs";
const BASE = process.env.PUBLIC_URL || "https://holder-xray.up.railway.app";
const cohort = JSON.parse(fs.readFileSync("data/cohort.json", "utf8")) as { cohort: { mint: string; symbol: string }[]; control: { mint: string; symbol: string }[] };
const all = [...cohort.cohort.map((x) => ({ ...x, g: "cohort" })), ...cohort.control.map((x) => ({ ...x, g: "control" }))];
const iso = (s: number) => new Date(s * 1000).toISOString().slice(0, 19).replace("T", " ");
type H = { address: string; kind: string; pct: number; amount: number; pnl: { buys: number | null } | null; funding: { funder: string; root: string; hops: string[]; rootKind: string; rootNote: string; lamports: number; ts: number | null } | null };
(async () => {
  for (const p of process.argv.slice(2)) {
    const t = all.find((x) => x.mint.startsWith(p));
    const mint = t?.mint ?? p;
    const d = await fetch(`${BASE}/api/report/${mint}?view=baseline`).then((r) => (r.ok ? r.json() : null));
    if (!d) { console.log(p, "no report"); continue; }
    const r = d.report;
    const by = new Map<string, H>(r.holders.map((h: H) => [h.address, h]));
    console.log(`\n## ${r.token.symbol} ${mint} (${t?.g ?? "user scan"}) holders ${r.market.holderCount} cgTop10 ${r.market.cgTop10Pct} scan ${new Date(r.generatedAt).toISOString().slice(0, 16)}`);
    console.log(`axis: persons ${d.axis.personWallets} linked ${d.axis.linkedWallets} largest ${d.axis.largestEntityWallets} synthetic ${d.axis.synthetic}; naive ${d.metrics.naiveTop10} real ${d.metrics.realTop10}`);
    if (d.annotations?.length) console.log("annotations:", JSON.stringify(d.annotations));
    for (const e of d.entities.filter((e: { members: string[] }) => e.members.length >= 2).slice(0, 3)) {
      const ms: H[] = e.members.map((m: string) => by.get(m)).filter(Boolean);
      const ts = ms.map((h) => h.funding?.ts).filter((x): x is number => !!x).sort((a, b) => a - b);
      const roots = new Set(ms.map((h) => h.funding?.root).filter(Boolean));
      const relayed = ms.filter((h) => (h.funding?.hops.length ?? 0) > 1).length;
      const lam = new Set(ms.map((h) => h.funding?.lamports));
      const amts = new Set(ms.map((h) => Math.round(h.amount)));
      const noBuy = ms.filter((h) => !h.pnl?.buys).length;
      console.log(`  ${e.id}: ${e.members.length} wallets ${e.pct.toFixed(2)}% signals ${e.signals.join("+")} conf ${e.confidence}; funded ${ts.length ? iso(ts[0]) + " → " + iso(ts[ts.length - 1]) : "n/a"}; roots ${[...roots].map((x) => String(x).slice(0, 8)).join(",")} (${[...roots].length}); relayed ${relayed}; distinct lamports ${lam.size}; distinct balances ${amts.size}; no DEX buys ${noBuy}; arrivals ${JSON.stringify(d.arrivals[e.id])}; rootNote ${ms[0]?.funding?.rootNote}`);
    }
    if (d.since?.now) console.log(`  now: price ${d.since.now.priceUsd} liq ${d.since.now.liquidityUsd} holders ${d.since.now.holderCount}`);
  }
})();
