import "../env";
import fs from "node:fs";
import { EXCHANGES } from "../../src/lib/services";
// Builds data/services.json (engine v1.1 registry) from: candidate list (scripts/v11/candidates.ts),
// first-activity times (scripts/v11/ages.ts) and holder spread (scripts/v11/holder-spread.ts).
// Uses funder and wallet properties only. No price or outcome data.
const [candF, agesF, multiF] = process.argv.slice(2);
const T0 = Date.parse("2026-12-07T10:53:55.877Z") / 1000;
const RULES = {
  candidate: "funder, relay, root or root's funder seen in >= 3 scanned tokens or funding >= 20 holder wallets",
  heuristicService: "candidate with >= 1,000 transactions in one page of history, first activity >= 30 days before T0, and either >= 10 tokens or < 2 funded holder wallets per token on average (global fan-out)",
  multiTokenTrader: "person wallet in the top 40 of >= 10 scanned tokens",
  minAgeDays: 30, minSigs: 1000, fanOutTokens: 10, maxWalletsPerToken: 2, traderTokens: 10,
};
const PUBLIC_TAGS: Record<string, { label: string; source: string }> = {
  "6LY1JzAFVZsP2a2xKrtU6znQMQ5h4i7tocWdgrkZzkzF": { label: "Kraken (hot wallet)", source: "public Solscan tag, reported in the external review of 2026-12-08" },
};
type Cand = { address: string; tokens: number; wallets: number; exchange: string | null; profile: { kind: string; sigs: number } | null };
const cand = JSON.parse(fs.readFileSync(candF, "utf8")) as Cand[];
const ages = JSON.parse(fs.readFileSync(agesF, "utf8")) as Record<string, number | null>;
const multi = JSON.parse(fs.readFileSync(multiF, "utf8")) as { address: string; tokens: number }[];
const services: { address: string; label: string; category: "exchange" | "service" | "issuer"; source: string; tokens?: number; wallets?: number; ageDays?: number | null }[] = [];
for (const [a, l] of Object.entries(EXCHANGES)) services.push({ address: a, label: l, category: "exchange", source: "seed list of public explorer tags (docs/RECON.md)" });
for (const [a, t] of Object.entries(PUBLIC_TAGS)) services.push({ address: a, label: t.label, category: "exchange", source: t.source });
// Manual entries (issuer allocations from the control-group review, 8-dic) are kept on rebuild.
const prev = fs.existsSync("data/services.json") ? (JSON.parse(fs.readFileSync("data/services.json", "utf8")) as { services: typeof services }).services : [];
for (const s of prev) if (s.category === "issuer") services.push(s);
const listed = new Set(services.map((s) => s.address));
for (const c of cand) {
  if (listed.has(c.address) || !c.profile || c.profile.sigs < RULES.minSigs) continue;
  const first = ages[c.address];
  const ageDays = first ? (T0 - first) / 86400 : null;
  if (ageDays === null || ageDays < RULES.minAgeDays) continue;
  if (c.tokens >= RULES.fanOutTokens || c.wallets / c.tokens < RULES.maxWalletsPerToken)
    services.push({ address: c.address, label: "high-volume service (heuristic)", category: "service", source: "heuristic: global fan-out", tokens: c.tokens, wallets: c.wallets, ageDays: Math.round(ageDays) });
}
const traders = multi.filter((m) => m.tokens >= RULES.traderTokens && !services.some((s) => s.address === m.address)).map((m) => ({ address: m.address, tokens: m.tokens }));
const out = { version: "v1.1", builtAt: new Date().toISOString(), basis: "stored reports of the 280 study tokens and user scans up to 2026-12-08 11:40 UTC", rules: RULES, services, multiTokenTraders: traders };
fs.writeFileSync("data/services.json", JSON.stringify(out, null, 1) + "\n");
console.log({ exchanges: services.filter((s) => s.category === "exchange").length, heuristic: services.filter((s) => s.category === "service").length, traders: traders.length });
