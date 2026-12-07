import fs from "node:fs";
import path from "node:path";
import { cg, cgGet, TTL, type CgPool } from "./coingecko";
import { dataDir, getDb, utcDay } from "./db";

// The December 2026 study: cohort selection (frozen once, rules in docs/PREREG.md) and the daily
// snapshot job. The frozen cohort lives in data/cohort.json (mints + a few derived T0 numbers, no raw
// API responses) so anyone can audit it.

// Written to the data volume when frozen; the published copy is committed to data/cohort.json.
export const COHORT_FILE = () => path.join(dataDir(), "cohort.json");
const REPO_COHORT_FILE = path.join(process.cwd(), "data", "cohort.json");
const UNIVERSE_QUERY =
  "networks=solana&pool_created_hour_max=720&reserve_in_usd_min=10000&h24_volume_usd_min=10000&tx_count_min=200&sort=pool_created_at_desc&include=base_token,dex";
const EXCLUDED_BASES = new Set([
  "So11111111111111111111111111111111111111112",
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
]);
const MAX_COHORT = 300;

export interface CohortEntry {
  mint: string;
  symbol: string;
  name: string;
  group: "cohort" | "control";
  launchpad: string;
  pool: string | null;
  dex: string | null;
  poolCreatedAt: string | null;
  t0: { priceUsd: number | null; fdvUsd: number | null; liquidityUsd: number | null; volume24hUsd: number | null };
}

export interface CohortFile {
  t0: string;
  rules: string;
  universe: { pools: number; plausibleMints: number; afterPoolAge: number };
  cohort: CohortEntry[];
  control: CohortEntry[];
}

export function launchpadFromDexes(mint: string, dexes: string[]): string {
  const d = new Set(dexes);
  if (mint.endsWith("pump") || d.has("pump-fun")) return "pump.fun";
  if (mint.endsWith("bonk") || d.has("raydium-launchlab") || d.has("letsbonk-fun")) return "LetsBonk/LaunchLab";
  if (/bags$/i.test(mint) || d.has("bags-fm")) return "Bags";
  if (d.has("meteora-dbc")) return "Meteora DBC";
  if (d.has("moonshot")) return "Moonshot";
  if (d.has("boop-fun")) return "boop.fun";
  return "other";
}

const num = (x: string | number | null | undefined) => (x === null || x === undefined || x === "" ? null : Number.isFinite(Number(x)) ? Number(x) : null);

export async function freezeCohort(log: (s: string) => void = console.log): Promise<CohortFile> {
  if (loadCohortFile()) throw new Error("Cohort already frozen");
  const t0 = new Date().toISOString();
  // 1. Universe
  const pools: { mint: string; symbol: string; name: string; pool: string; dex: string; created: string | null; liq: number; vol: number; fdv: number; price: number | null }[] = [];
  for (let page = 1; page <= 80; page++) {
    const r = await cg.megafilter(UNIVERSE_QUERY, page);
    const inc = new Map((r.data.included || []).map((i) => [i.id, i]));
    for (const p of r.data.data) {
      const base = inc.get(p.relationships.base_token.data.id);
      pools.push({
        mint: p.relationships.base_token.data.id.replace(/^solana_/, ""),
        symbol: base?.attributes.symbol || "?",
        name: base?.attributes.name || "?",
        pool: p.attributes.address,
        dex: p.relationships.dex.data.id,
        created: p.attributes.pool_created_at,
        liq: Number(p.attributes.reserve_in_usd),
        vol: Number(p.attributes.volume_usd.h24),
        fdv: Number(p.attributes.fdv_usd),
        price: num((p.attributes as unknown as { base_token_price_usd?: string }).base_token_price_usd),
      });
    }
    log(`megafilter page ${page}: ${r.data.data.length} pools`);
    if (r.data.data.length < 20) break;
  }
  // 2. Plausibility + dedupe
  const best = new Map<string, (typeof pools)[number]>();
  for (const p of pools) {
    if (EXCLUDED_BASES.has(p.mint)) continue;
    if (!(p.fdv > 0) || p.liq > 0.6 * p.fdv) continue;
    const cur = best.get(p.mint);
    if (!cur || cur.liq < p.liq) best.set(p.mint, p);
  }
  log(`universe: ${pools.length} pools, ${best.size} plausible mints`);
  // 3. Oldest pool <= 30 days + launchpad
  const cutoff = Date.now() - 30 * 864e5;
  const kept: CohortEntry[] = [];
  let i = 0;
  for (const p of best.values()) {
    i++;
    const tp = await cg.pools(p.mint);
    const list: CgPool[] = tp.data.data || [];
    const oldest = list.map((x) => x.attributes.pool_created_at).filter(Boolean).sort()[0] || p.created;
    if (oldest && Date.parse(oldest) < cutoff) continue;
    kept.push({
      mint: p.mint, symbol: p.symbol, name: p.name, group: "cohort",
      launchpad: launchpadFromDexes(p.mint, list.map((x) => x.relationships.dex.data.id)),
      pool: p.pool, dex: p.dex, poolCreatedAt: oldest,
      t0: { priceUsd: null, fdvUsd: null, liquidityUsd: null, volume24hUsd: null },
    });
    if (i % 25 === 0) log(`pool age check ${i}/${best.size}, kept ${kept.length}`);
  }
  const afterPoolAge = kept.length;
  const byLiq = [...kept].sort((a, b) => (best.get(b.mint)!.liq - best.get(a.mint)!.liq));
  const cohort = byLiq.slice(0, MAX_COHORT);
  // 4. Control group
  const control = await controlGroup(log);
  const file: CohortFile = {
    t0,
    rules: "docs/PREREG.md",
    universe: { pools: pools.length, plausibleMints: best.size, afterPoolAge },
    cohort,
    control,
  };
  // 5. T0 snapshot for everyone (also fills the t0 numbers in the file)
  for (const e of [...cohort, ...control]) {
    const s = await takeSnapshot(e.mint);
    e.t0 = { priceUsd: s.priceUsd, fdvUsd: s.fdvUsd, liquidityUsd: s.liquidityUsd, volume24hUsd: s.volume24hUsd };
  }
  fs.mkdirSync(path.dirname(COHORT_FILE()), { recursive: true });
  fs.writeFileSync(COHORT_FILE(), JSON.stringify(file, null, 1));
  loadCohortIntoDb(file);
  log(`frozen: ${cohort.length} cohort + ${control.length} control at ${t0}`);
  return file;
}

export async function controlGroup(log: (s: string) => void): Promise<CohortEntry[]> {
  const out: CohortEntry[] = [];
  for (let page = 1; page <= 3 && out.length < 30; page++) {
    const markets = await cgGet<{ id: string; symbol: string; name: string }[]>(
      `/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=100&page=${page}`,
      TTL.day,
    );
    for (const c of markets.data) {
      if (out.length >= 30) break;
      if (/usd/i.test(c.symbol)) continue; // dollar-pegged
      const d = await cgGet<{ asset_platform_id: string | null; platforms: Record<string, string>; categories: string[] }>(
        `/coins/${c.id}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false&sparkline=false`,
        TTL.day,
      );
      const mint = d.data.platforms?.solana;
      if (d.data.asset_platform_id !== "solana" || !mint) continue;
      const cats = (d.data.categories || []).join("|").toLowerCase();
      if (/stablecoin|wrapped|bridged|liquid staking|liquid-staking|tokenized|lp tokens?|liquidity provider|yield-bearing/.test(cats)) continue;
      if (/liquidity provider|lp token/i.test(c.name)) continue;
      out.push({ mint, symbol: c.symbol.toUpperCase(), name: c.name, group: "control", launchpad: "control", pool: null, dex: null, poolCreatedAt: null, t0: { priceUsd: null, fdvUsd: null, liquidityUsd: null, volume24hUsd: null } });
    }
  }
  log(`control group: ${out.length}`);
  return out;
}

export function loadCohortFile(): CohortFile | null {
  for (const f of [COHORT_FILE(), REPO_COHORT_FILE]) if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, "utf8"));
  return null;
}

export function loadCohortIntoDb(file = loadCohortFile()) {
  if (!file) return;
  const d = getDb();
  const st = d.prepare("INSERT INTO cohort (mint, grp, json, frozen_at) VALUES (?, ?, ?, ?) ON CONFLICT(mint) DO NOTHING");
  for (const e of [...file.cohort, ...file.control]) st.run(e.mint, e.group, JSON.stringify(e), Date.parse(file.t0));
}

export interface Snapshot {
  takenAt: number;
  priceUsd: number | null;
  fdvUsd: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  holderCount: number | null;
  cgTop10Pct: number | null;
  topHoldersUpdatedAt: string | null;
  top: { address: string; amount: number; pct: number; label: string | null }[];
  error?: string;
}

/** Daily data point for one token: market numbers + holder count + top 40 holders (3 calls). */
export async function takeSnapshot(mint: string): Promise<Snapshot> {
  const day = utcDay();
  const prev = getDb().prepare("SELECT json FROM snapshots WHERE mint = ? AND day = ?").get(mint, day) as { json: string } | undefined;
  if (prev) return JSON.parse(prev.json);
  let snap: Snapshot;
  try {
    const [t, i, h] = await Promise.all([cg.token(mint), cg.info(mint), cg.topHolders(mint)]);
    const ta = t.data.data.attributes;
    const ia = i.data.data.attributes;
    snap = {
      takenAt: Date.now(),
      priceUsd: num(ta.price_usd),
      fdvUsd: num(ta.fdv_usd),
      liquidityUsd: num(ta.total_reserve_in_usd),
      volume24hUsd: num(ta.volume_usd?.h24),
      holderCount: ia.holders?.count ?? null,
      cgTop10Pct: num(ia.holders?.distribution_percentage?.top_10),
      topHoldersUpdatedAt: h.data.data.attributes.last_updated_at || null,
      top: (h.data.data.attributes.holders || []).map((x) => ({ address: x.address, amount: Number(x.amount), pct: Number(x.percentage), label: x.label })),
    };
  } catch (e) {
    // A token that disappears from CoinGecko is recorded, never dropped (PREREG: counts as dead).
    snap = { takenAt: Date.now(), priceUsd: null, fdvUsd: null, liquidityUsd: null, volume24hUsd: null, holderCount: null, cgTop10Pct: null, topHoldersUpdatedAt: null, top: [], error: (e as Error).message.slice(0, 200) };
  }
  getDb().prepare("INSERT INTO snapshots (mint, day, taken_at, json) VALUES (?, ?, ?, ?) ON CONFLICT(mint, day) DO NOTHING").run(mint, day, snap.takenAt, JSON.stringify(snap));
  return snap;
}

export function cohortMints(): { mint: string; group: string }[] {
  return getDb().prepare("SELECT mint, grp AS \"group\" FROM cohort").all() as { mint: string; group: string }[];
}
