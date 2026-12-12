import { corroborateV12, factsV11, groupsV11, groupsV12 } from "./engine/v11";
import { cg, type CgHolder, type CgPool } from "./coingecko";
import { getDb, utcDay } from "./db";
import { isOnCurve } from "./base58";
import { accountOwners, addressProfile, firstFunding, mintCreatedAt, ownerBalance, rpcMode, SYSTEM_PROGRAM, topHoldersFromChain } from "./solana";
import { BURN, EXCHANGES, POOL_AUTHORITIES, PROGRAMS } from "./services";
import { buildLinkGroups } from "./engine/links";
import { canSpend, PAUSED_NOTE, type Priority } from "./budget";
import { analyze } from "./engine/metrics";
import { buildSummary } from "./engine/summary";
import type { FundingFact, Holder, HolderKind, LinkGroup, ScanFacts, TokenTransferFact, TradeFact } from "./engine/types";

// Orchestrates one token scan: gathers facts (CoinGecko first, Solana RPC for what CoinGecko does not
// have), runs the engine, stores the report. Progress is reported step by step for the live UI.

export const REPORT_VERSION = 1;
/** Entity engine version. v1 = the engine at the T0 commit; confirmatory study tests always use v1. */
export const ENGINE_VERSION = "v1";
export const T0_ENGINE_COMMIT = "4b3983a";
export const RPC_TOP100_MAX_HOLDERS = 50_000;
const TRACE_TOP_PERSONS = 40; // CoinGecko wallet transfers/trades per holder
const MAX_BRIDGE_HOPS = 2;

export type Progress = (step: string, detail?: string) => void;

export interface Report {
  version: number;
  mint: string;
  generatedAt: number;
  token: { name: string; symbol: string; imageUrl: string | null; decimals: number; launchpad: string | null; createdAt: number | null; coingeckoId: string | null };
  market: {
    priceUsd: number | null;
    fdvUsd: number | null;
    marketCapUsd: number | null;
    liquidityUsd: number | null;
    volume24hUsd: number | null;
    holderCount: number | null;
    cgTop10Pct: number | null;
    gtScore: number | null;
    mintAuthority: string | null;
    freezeAuthority: string | null;
    topPools: { address: string; name: string; dex: string; liquidityUsd: number | null; createdAt: string | null }[];
  };
  holders: Holder[];
  groups: LinkGroup[];
  facts: { transfers: number; launchTrades: number; walletTrades: number; launchTs: number | null };
  coverage: {
    topHoldersSource: string;
    topHoldersUpdatedAt: string | null;
    indexCheck: { address: string; coingecko: number; rpc: number; diffPct: number }[];
    indexLagWarning: boolean;
    fundingMode: "helius" | "unavailable" | "paused";
    /** Person wallets left untraced because the daily RPC budget ran out (9-dic). */
    fundingPaused?: number;
    notes: string[];
  };
  previousDay: string | null;
  /** Raw evidence the engine used, so entities can be recomputed without calling any API. */
  evidence?: {
    transfers: TokenTransferFact[];
    launchTrades: TradeFact[];
    counterpartyKinds: ScanFacts["counterpartyKinds"];
    source: "scan" | "cache-backfill";
    check?: string;
  };
  engine?: { version: string; commit: string | null };
  behaviorInputs: { previous: ScanFacts["previous"]; walletTrades: TradeFact[] };
  durationMs: number;
}

export async function scanToken(mint: string, progress: Progress = () => {}, opts: { maxHolders?: 40 | 100; priority?: Priority } = {}): Promise<Report> {
  const maxHolders = opts.maxHolders ?? 100;
  const t0 = Date.now();
  const notes: string[] = [];

  progress("market", "Reading token, pools and holder stats from CoinGecko");
  const [tok, info, pools] = await Promise.all([cg.token(mint), cg.info(mint), cg.pools(mint)]);
  const ta = tok.data.data.attributes;
  const ia = info.data.data.attributes;
  const totalSupply = num(ta.normalized_total_supply);
  const priceUsd = num(ta.price_usd);
  const poolList: CgPool[] = pools.data.data || [];
  const poolAddrs = new Set(poolList.map((p) => p.attributes.address));
  // What a holder checker sees, sent to the scan screen as soon as it is known (Addendum 12-dic §3.1).
  progress(
    "checker",
    JSON.stringify({
      symbol: ta.symbol, name: ta.name, holders: ia.holders?.count ?? null, top10Pct: num(ia.holders?.distribution_percentage?.top_10 ?? null),
      fdvUsd: num(ta.fdv_usd), liquidityUsd: num(ta.total_reserve_in_usd),
    }),
  );

  progress("holders", "Top holders with PnL (CoinGecko top_holders)");
  const th = await cg.topHolders(mint);
  const cgHolders: CgHolder[] = th.data.data.attributes.holders || [];
  let holders: Holder[] = cgHolders.map((h) => ({
    address: h.address,
    rank: h.rank,
    amount: Number(h.amount),
    pct: Number(h.percentage),
    valueUsd: num(h.value),
    source: "coingecko",
    label: h.label,
    kind: "person" as HolderKind,
    kindReason: "wallet",
    pnl:
      h.total_buy_count === null && h.average_buy_price_usd === null
        ? null
        : {
            avgBuyUsd: num(h.average_buy_price_usd),
            buys: h.total_buy_count,
            sells: h.total_sell_count,
            unrealizedUsd: num(h.unrealized_pnl_usd),
            unrealizedPct: num(h.unrealized_pnl_percentage),
            realizedUsd: num(h.realized_pnl_usd),
          },
    funding: null,
    fundingStatus: "unavailable",
  }));

  const holderCount = ia.holders?.count ?? null;
  let topSource = "CoinGecko top_holders (top 40)";
  const priority = opts.priority || "background";
  // Every RPC call of a scan checks the daily budget (11-dic (e) §2), not only the funding trace.
  const rpcOk = () => rpcMode() !== "helius" || canSpend(priority);
  if (maxHolders > 40 && rpcMode() === "helius" && totalSupply && holderCount !== null && holderCount <= RPC_TOP100_MAX_HOLDERS && !rpcOk()) {
    notes.push(`${PAUSED_NOTE}: ranks 41-100 were not read.`);
  } else if (maxHolders > 40 && rpcMode() === "helius" && totalSupply && holderCount !== null && holderCount <= RPC_TOP100_MAX_HOLDERS) {
    progress("holders", "Extending to top 100 from chain (getProgramAccounts)");
    try {
      const chainTop = await topHoldersFromChain(mint, ta.decimals, 100);
      const known = new Set(holders.map((h) => h.address));
      const extra = chainTop.filter((x) => !known.has(x.owner));
      const minCg = Math.min(...holders.map((h) => h.amount));
      let rank = holders.length;
      for (const x of extra) {
        if (holders.length >= 100) break;
        if (x.amount > minCg * 1.001) continue; // CoinGecko already ranks above this
        holders.push({
          address: x.owner, rank: ++rank, amount: x.amount, pct: (x.amount / totalSupply) * 100,
          valueUsd: priceUsd !== null ? x.amount * priceUsd : null, source: "rpc", label: null, kind: "person",
          kindReason: "wallet", pnl: null, funding: null, fundingStatus: "unavailable",
        });
      }
      topSource = `CoinGecko top_holders (top 40) + Solana RPC (ranks 41-${holders.length})`;
    } catch (e) {
      notes.push(`Could not extend beyond the top 40 from chain: ${(e as Error).message}`);
    }
  } else if (maxHolders === 40) {
    notes.push("Top 40 holders (CoinGecko). Ranks 41-100 are traced only on request.");
  } else if (holderCount !== null && holderCount > RPC_TOP100_MAX_HOLDERS) {
    notes.push(`Token has ${holderCount.toLocaleString("en-US")} holders: analysis covers CoinGecko's top 40.`);
  } else if (rpcMode() !== "helius") {
    notes.push("No keyed RPC configured: analysis covers CoinGecko's top 40.");
  }

  progress("classify", "Separating pools, exchanges, programs and burn addresses from people");
  const owners = rpcOk() ? await accountOwners(holders.map((h) => h.address)).catch(() => new Map()) : new Map();
  holders = holders.map((h) => classify(h, poolAddrs, owners.get(h.address)));

  progress("index-check", "Cross-checking 3 balances against Solana RPC");
  const indexCheck: Report["coverage"]["indexCheck"] = [];
  for (const h of holders.filter((x) => x.kind === "person" && x.source === "coingecko").slice(0, 3)) {
    if (!rpcOk()) break;
    try {
      const rpcAmt = await ownerBalance(h.address, mint);
      indexCheck.push({ address: h.address, coingecko: h.amount, rpc: rpcAmt, diffPct: h.amount ? ((rpcAmt - h.amount) / h.amount) * 100 : 0 });
    } catch {
      /* the check is best-effort */
    }
  }
  const indexLagWarning = indexCheck.some((c) => Math.abs(c.diffPct) > 2);

  // ---- launch window ----
  let launchTs: number | null = null;
  try {
    launchTs = rpcOk() ? await mintCreatedAt(mint) : null;
  } catch {
    launchTs = null;
  }
  if (!launchTs) {
    const created = poolList.map((p) => p.attributes.pool_created_at).filter(Boolean).sort()[0];
    if (created) launchTs = Math.floor(Date.parse(created!) / 1000);
  }

  // ---- S1: first funders ----
  const persons = holders.filter((h) => h.kind === "person");
  const fundingAvailable = rpcMode() === "helius";
  let fundingPaused = 0;
  const traced = persons.filter((h) => h.source === "coingecko").slice(0, TRACE_TOP_PERSONS);
  const nowS = Math.floor(Date.now() / 1000);
  const fromS = Math.max(nowS - 30 * 86400 + 600, launchTs ? launchTs - 60 : 0);
  const from = isoMin(fromS);
  const to = isoMin(nowS);
  const transfers: TokenTransferFact[] = [];
  const walletTrades: TradeFact[] = [];
  let i = 0;
  // The funding trace (Solana RPC) and the transfers and trades (CoinGecko) do not depend on each other: they run at the
  // same time (Addendum 12-dic §3.3), each at its own provider's pace, so a scan waits for the longer one only.
  const fundingPhase = async () => {
    if (fundingAvailable) {
      let i = 0;
      for (const h of persons) {
        progress("funding", `Tracing first SOL funder ${++i}/${persons.length}`);
        // Out of daily RPC budget: the wallet is marked untraced (never "no links").
        if (!canSpend(priority)) {
          h.fundingStatus = "unavailable";
          h.fundingNote = PAUSED_NOTE;
          fundingPaused++;
          continue;
        }
        try {
          const f = await traceFunding(h.address);
          h.funding = f.fact;
          h.fundingStatus = f.fact ? "found" : "unknown";
          if (f.note) h.fundingNote = f.note;
        } catch (e) {
          h.fundingStatus = "unknown";
          h.fundingNote = `RPC error: ${(e as Error).message.slice(0, 80)}`;
        }
      }
      if (fundingPaused) notes.push(`${PAUSED_NOTE} (${fundingPaused} of ${persons.length} wallets not traced; this is not "no links").`);
    } else {
      notes.push("Same-first-funder signal (S1) not available: it needs a Helius RPC key.");
    }
  };
  // ---- S2 + S4: wallet transfers and trades from CoinGecko ----
  const transfersPhase = async () => {
    await pool(traced, 4, async (h) => {
      progress("transfers", `Token transfers and trades per wallet ${++i}/${traced.length}`);
      try {
        const r = await cg.walletTransfers(h.address, mint, from, to);
        for (const x of r.data.data || []) {
          const a = x.attributes;
          const cp = a.direction === "in" ? a.from_address : a.to_address;
          if (!cp || cp === h.address) continue;
          transfers.push({ holder: h.address, counterparty: cp, direction: a.direction, amount: Number(a.amount), ts: Date.parse(a.block_timestamp) / 1000, tx: a.tx_hash });
        }
      } catch (e) {
        notes.push(`Transfers unavailable for ${h.address.slice(0, 6)}…: ${(e as Error).message.slice(0, 60)}`);
      }
      try {
        const r = await cg.walletTrades(h.address, mint);
        for (const x of r.data.data || []) {
          const a = x.attributes;
          walletTrades.push({ wallet: h.address, block: a.block_number, ts: Date.parse(a.block_timestamp) / 1000, kind: a.kind, volumeUsd: Number(a.volume_in_usd), tx: a.tx_hash });
        }
      } catch {
        /* trades are optional (S4, behavior) */
      }
    });
  };
  await Promise.all([fundingPhase(), transfersPhase()]);

  // Kind of the senders that delivered tokens to >= 2 holders (S2 guard: never through a service).
  progress("counterparties", "Checking token senders are not pools, programs or exchanges");
  const counterpartyKinds: ScanFacts["counterpartyKinds"] = {};
  const senderCount = new Map<string, number>();
  for (const t of transfers) if (t.direction === "in") senderCount.set(t.counterparty, (senderCount.get(t.counterparty) || 0) + 1);
  for (const [addr, c] of senderCount) {
    if (c < 2 || holders.some((h) => h.address === addr)) continue;
    counterpartyKinds[addr] = rpcOk() ? await kindForLink(addr) : "unknown";
  }

  // ---- S3: launch-window trades ----
  const launchTrades: TradeFact[] = [];
  if (launchTs && nowS - launchTs < 30 * 86400 - 3600) {
    progress("launch", "Reading launch-window trades (trades/range)");
    try {
      let cursor: string | undefined;
      for (let p = 0; p < 3; p++) {
        const r = await cg.tradesRange(mint, launchTs - 5, launchTs + 120, cursor);
        for (const x of r.data.data || []) {
          const a = x.attributes;
          launchTrades.push({ wallet: a.tx_from_address, block: a.block_number, ts: Date.parse(a.block_timestamp) / 1000, kind: a.kind, volumeUsd: Number(a.volume_in_usd), tx: a.tx_hash });
        }
        cursor = r.data.meta?.next_cursor || undefined;
        if (!cursor) break;
      }
    } catch (e) {
      notes.push(`Launch trades unavailable: ${(e as Error).message.slice(0, 80)}`);
    }
  } else {
    notes.push("Launch is older than 30 days: launch-bundle signal (S3) not evaluated.");
  }

  const previous = previousAmounts(mint);
  const facts: ScanFacts = {
    mint, symbol: ta.symbol, name: ta.name, priceUsd, liquidityUsd: num(ta.total_reserve_in_usd), totalSupply,
    holderCount, cgTop10Pct: num(ia.holders?.distribution_percentage?.top_10 ?? null), holders, transfers, launchTrades,
    launchTs, walletTrades, counterpartyKinds, previous, now: Date.now(),
  };
  progress("engine", "Grouping wallets into entities");
  const groups = buildLinkGroups(facts);

  const report: Report = {
    version: REPORT_VERSION,
    mint,
    generatedAt: Date.now(),
    token: {
      name: ta.name, symbol: ta.symbol, imageUrl: ta.image_url && ta.image_url !== "missing.png" ? ta.image_url : null, decimals: ta.decimals,
      launchpad: launchpadOf(mint, poolList), createdAt: launchTs, coingeckoId: ta.coingecko_coin_id,
    },
    market: {
      priceUsd, fdvUsd: num(ta.fdv_usd), marketCapUsd: num(ta.market_cap_usd), liquidityUsd: num(ta.total_reserve_in_usd),
      volume24hUsd: num(ta.volume_usd?.h24), holderCount, cgTop10Pct: facts.cgTop10Pct, gtScore: ia.gt_score ?? null,
      mintAuthority: ia.mint_authority ?? null, freezeAuthority: ia.freeze_authority ?? null,
      topPools: poolList.slice(0, 5).map((p) => ({
        address: p.attributes.address, name: p.attributes.name, dex: p.relationships.dex.data.id,
        liquidityUsd: num(p.attributes.reserve_in_usd), createdAt: p.attributes.pool_created_at,
      })),
    },
    holders,
    groups,
    facts: { transfers: transfers.length, launchTrades: launchTrades.length, walletTrades: walletTrades.length, launchTs },
    coverage: {
      topHoldersSource: topSource, topHoldersUpdatedAt: th.data.data.attributes.last_updated_at || null, indexCheck,
      indexLagWarning, fundingMode: fundingAvailable ? (fundingPaused ? "paused" : "helius") : "unavailable", fundingPaused, notes,
    },
    previousDay: previous?.day ?? null,
    evidence: { transfers, launchTrades, counterpartyKinds, source: "scan" },
    engine: { version: ENGINE_VERSION, commit: (process.env.RAILWAY_GIT_COMMIT_SHA || "").slice(0, 7) || null },
    behaviorInputs: { previous, walletTrades },
    durationMs: Date.now() - t0,
  };
  saveReport(report);
  progress("done", `Done in ${Math.round(report.durationMs / 1000)} s`);
  return report;
}

/** Engine output for a stored report, with the UI toggles applied. */
export type EngineVersion = "v1" | "v1.1" | "v1.2";

/** v1 = the registered engine (groups stored at scan time). v1.1 = registry + stricter direct S1 (8-dic). */
export function evaluate(report: Report, opts: { highConfidenceOnly: boolean; includeNonPersons: boolean; engine?: EngineVersion }) {
  const engine = opts.engine || "v1";
  const raw = factsFromReport(report);
  const facts = engine === "v1" ? raw : factsV11(raw);
  const groups = engine === "v1.2" ? groupsV12(raw, report.groups) : engine === "v1.1" ? groupsV11(raw, report.groups) : report.groups;
  const res = analyze(facts, groups, engine === "v1.2" ? { ...opts, corroborate: corroborateV12 } : opts);
  return { ...res, engine, summary: buildSummary(report.token.symbol, res.metrics, res.entities) };
}

export function factsFromReport(report: Report): ScanFacts {
  return {
    mint: report.mint, symbol: report.token.symbol, name: report.token.name, priceUsd: report.market.priceUsd,
    liquidityUsd: report.market.liquidityUsd, totalSupply: null, holderCount: report.market.holderCount,
    cgTop10Pct: report.market.cgTop10Pct, holders: report.holders, transfers: report.evidence?.transfers || [],
    launchTrades: report.evidence?.launchTrades || [], launchTs: report.facts.launchTs,
    walletTrades: report.behaviorInputs?.walletTrades || [], counterpartyKinds: report.evidence?.counterpartyKinds || {}, previous: report.behaviorInputs?.previous || null,
    now: report.generatedAt,
  };
}

// A funder is a relay when it received its own first SOL shortly before and forwarded most of it on:
// the classic disposable hop between a distributor and the wallets it creates.
const RELAY_WINDOW_S = 600;
const RELAY_FORWARD_SHARE = 0.9;

export async function traceFunding(wallet: string): Promise<{ fact: FundingFact | null; note?: string }> {
  const f = await firstFunding(wallet);
  if (f.status !== "found") return { fact: null, note: f.reason };
  const hops = [f.funder];
  let root = f.funder;
  let rootTs = f.ts;
  let rootLamports = f.lamports;
  let relayed = false;
  let rootKind: FundingFact["rootKind"] = "unknown";
  let rootNote = "";
  for (let hop = 0; hop <= MAX_BRIDGE_HOPS; hop++) {
    const ex = EXCHANGES[root];
    if (ex) {
      rootKind = "service";
      rootNote = `${ex} (exchange)`;
      break;
    }
    const prof0 = await addressProfile(root);
    // Cheap pre-check (1 credit): a relay's whole history starts right before it funded the holder.
    const maybeRelay = prof0.firstTs !== null && rootTs !== null && rootTs - prof0.firstTs >= 0 && rootTs - prof0.firstTs <= RELAY_WINDOW_S;
    if (hop < MAX_BRIDGE_HOPS && maybeRelay) {
      const up = await firstFunding(root);
      const isRelay =
        up.status === "found" && up.ts !== null && rootTs !== null &&
        rootTs - up.ts >= 0 && rootTs - up.ts <= RELAY_WINDOW_S && rootLamports >= RELAY_FORWARD_SHARE * up.lamports * 0.99;
      if (up.status === "found" && isRelay) {
        root = up.funder;
        rootTs = up.ts;
        rootLamports = up.lamports;
        hops.push(root);
        relayed = true;
        continue;
      }
    }
    const prof = await addressProfile(root);
    if (prof.kind === "program" || prof.kind === "program_owned") {
      rootKind = "service";
      rootNote = "program-controlled address";
    } else if (prof.kind === "hub" && !relayed) {
      rootKind = "service";
      rootNote = `high-activity address (${prof.sigs} txs in ${prof.spanDays?.toFixed(1)} days)`;
    } else {
      rootKind = "wallet";
      rootNote = relayed ? `reached through ${hops.length - 1} relay wallet(s)` : "wallet";
    }
    break;
  }
  return { fact: { funder: f.funder, root, hops, rootKind, rootNote, lamports: f.lamports, ts: f.ts, signature: f.signature } };
}

async function kindForLink(addr: string): Promise<"wallet" | "service" | "bridge" | "unknown"> {
  if (EXCHANGES[addr] || POOL_AUTHORITIES[addr] || BURN[addr]) return "service";
  if (!isOnCurve(addr)) return "service";
  if (rpcMode() === "public") return "unknown";
  try {
    const p = await addressProfile(addr);
    if (p.kind === "wallet") return "wallet";
    if (p.kind === "bridge") return "bridge";
    return "service";
  } catch {
    return "unknown";
  }
}

function classify(h: Holder, poolAddrs: Set<string>, acct: { owner: string; executable: boolean } | null | undefined): Holder {
  const set = (kind: HolderKind, kindReason: string): Holder => ({ ...h, kind, kindReason });
  if (BURN[h.address]) return set("burn", BURN[h.address]);
  if (EXCHANGES[h.address]) return set("exchange", `${EXCHANGES[h.address]} (exchange)`);
  if (h.label === "LP" || poolAddrs.has(h.address)) return set("lp", "liquidity pool");
  if (POOL_AUTHORITIES[h.address]) return set("lp", POOL_AUTHORITIES[h.address]);
  if (acct?.executable) return set("program", "program account");
  if (acct && acct.owner !== SYSTEM_PROGRAM) return set("program", PROGRAMS[acct.owner] ? `held by ${PROGRAMS[acct.owner]}` : "owned by a program (vault, lock, pool or multisig)");
  if (!isOnCurve(h.address)) return set("program", "program-derived address (no private key)");
  return h;
}

function launchpadOf(mint: string, pools: CgPool[]): string | null {
  const dexes = new Set(pools.map((p) => p.relationships.dex.data.id));
  if (mint.endsWith("pump") || dexes.has("pump-fun")) return "pump.fun";
  if (mint.endsWith("bonk") || dexes.has("raydium-launchlab") || dexes.has("letsbonk-fun")) return "LetsBonk / LaunchLab";
  if (/bags$/i.test(mint) || dexes.has("bags-fm")) return "Bags";
  if (dexes.has("meteora-dbc")) return "Meteora DBC";
  if (dexes.has("moonshot")) return "Moonshot";
  if (dexes.has("boop-fun")) return "boop.fun";
  return null;
}

function previousAmounts(mint: string): ScanFacts["previous"] {
  const row = getDb()
    .prepare("SELECT day, json FROM report_history WHERE mint = ? AND day < ? ORDER BY day DESC LIMIT 1")
    .get(mint, utcDay()) as { day: string; json: string } | undefined;
  if (!row) return null;
  const r = JSON.parse(row.json) as Report;
  return { day: row.day, amounts: Object.fromEntries(r.holders.map((h) => [h.address, h.amount])) };
}

function saveReport(report: Report) {
  const json = JSON.stringify(report);
  const d = getDb();
  d.prepare("INSERT INTO reports (mint, json, created_at) VALUES (?, ?, ?) ON CONFLICT(mint) DO UPDATE SET json = excluded.json, created_at = excluded.created_at").run(report.mint, json, report.generatedAt);
  d.prepare("INSERT INTO report_history (mint, day, json, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(mint, day) DO UPDATE SET json = excluded.json, created_at = excluded.created_at").run(report.mint, utcDay(report.generatedAt), json, report.generatedAt);
}

export function loadReport(mint: string): Report | null {
  const row = getDb().prepare("SELECT json FROM reports WHERE mint = ?").get(mint) as { json: string } | undefined;
  return row ? JSON.parse(row.json) : null;
}

export type ReportViewKind = "baseline" | "latest";
export interface ViewInfo { view: ReportViewKind; baselineAt: number | null; latestAt: number | null }

/**
 * Cohort tokens open on the pinned T0 baseline scan by default; "latest" is the newest scan (a visitor's
 * rescan is stored apart and never replaces the baseline). Tokens outside the cohort only have "latest".
 */
export function loadView(mint: string, want?: string | null): { report: Report; info: ViewInfo } | null {
  const row = getDb().prepare("SELECT json FROM snapshots WHERE mint = ? AND day = 't0'").get(`${mint}:baseline`) as { json: string } | undefined;
  const base = row ? (JSON.parse(row.json) as Report) : null;
  const latest = loadReport(mint);
  const info = (view: ReportViewKind): ViewInfo => ({ view, baselineAt: base?.generatedAt ?? null, latestAt: latest?.generatedAt ?? null });
  if (base && (want !== "latest" || !latest)) return { report: base, info: info("baseline") };
  return latest ? { report: latest, info: info("latest") } : null;
}

const num = (x: string | number | null | undefined): number | null => {
  if (x === null || x === undefined || x === "") return null;
  const n = Number(x);
  return Number.isFinite(n) ? n : null;
};

const isoMin = (s: number) => new Date(s * 1000).toISOString().slice(0, 16);

async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) await fn(items[i++]);
  }));
}
