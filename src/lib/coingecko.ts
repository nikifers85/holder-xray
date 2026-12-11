import { OFFLINE } from "./dryRun";
import { cacheGet, cacheSet, callTotals, countCall } from "./db";

// Server-only CoinGecko Pro client. The key never leaves this module: it is read from the
// environment, sent as a header, and scrubbed from every error message.

const BASE = "https://pro-api.coingecko.com/api/v3";
const MIN_INTERVAL_MS = 150; // 400 requests/minute ceiling (plan allows 500)
const MAX_RETRIES = 5;
// Hard budget for calls made before the submission (the rest is reserved for judging).
const BUDGET = Number(process.env.CG_CALL_BUDGET || 200_000);

export class CoinGeckoError extends Error {
  constructor(
    message: string,
    public status: number,
    public endpoint: string,
  ) {
    super(message);
  }
}

export interface Cached<T> {
  data: T;
  fetchedAt: number;
  fromCache: boolean;
  stale: boolean;
}

// One limiter per process, not per bundled copy of this module (Next.js loads it separately for the jobs,
// the route handlers and the pages; Addendum 11-dic §0).
const lim = (() => {
  const g = globalThis as unknown as { __hxLimiter_cg?: { lastStart: number; chain: Promise<void> } };
  return (g.__hxLimiter_cg ??= { lastStart: 0, chain: Promise.resolve() });
})();

function slot(): Promise<void> {
  // Space request *starts* by MIN_INTERVAL_MS; requests may still overlap in flight.
  const next = lim.chain.then(async () => {
    const wait = lim.lastStart + MIN_INTERVAL_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lim.lastStart = Date.now();
  });
  lim.chain = next.catch(() => {});
  return next;
}

function apiKey(): string {
  const k = process.env.COINGECKO_API_KEY;
  if (!k) throw new CoinGeckoError("COINGECKO_API_KEY is not set", 500, "config");
  return k;
}

function scrub(s: string): string {
  const k = process.env.COINGECKO_API_KEY;
  return k ? s.split(k).join("<redacted>") : s;
}

/** Endpoint template used for counting, e.g. /onchain/networks/solana/tokens/:addr/top_holders */
export function endpointTemplate(path: string): string {
  return path
    .split("?")[0]
    .replace(/[1-9A-HJ-NP-Za-km-z]{32,44}/g, ":addr");
}

export function budgetLeft(): number {
  return BUDGET - callTotals("coingecko").total;
}

async function rawGet(path: string): Promise<unknown> {
  const endpoint = endpointTemplate(path);
  if (OFFLINE) throw new CoinGeckoError("dry run: offline, cached copies only", 503, endpoint);
  let attempt = 0;
  for (;;) {
    await slot();
    countCall("coingecko", endpoint);
    let res: Response;
    try {
      res = await fetch(BASE + path, {
        headers: { "x-cg-pro-api-key": apiKey(), accept: "application/json" },
        signal: AbortSignal.timeout(20_000),
      });
    } catch (e) {
      if (attempt++ < MAX_RETRIES) {
        await backoff(attempt);
        continue;
      }
      throw new CoinGeckoError(scrub(`network error: ${(e as Error).message}`), 503, endpoint);
    }
    if (res.ok) return res.json();
    const retryable = res.status === 429 || res.status >= 500;
    if (retryable && attempt++ < MAX_RETRIES) {
      const ra = Number(res.headers.get("retry-after"));
      await backoff(attempt, Number.isFinite(ra) && ra > 0 ? ra * 1000 : 0);
      continue;
    }
    const text = scrub((await res.text()).slice(0, 300));
    throw new CoinGeckoError(`CoinGecko ${res.status} on ${endpoint}: ${text}`, res.status, endpoint);
  }
}

function backoff(attempt: number, floorMs = 0) {
  const base = Math.min(30_000, 1000 * 2 ** (attempt - 1));
  const ms = Math.max(floorMs, base + Math.random() * base * 0.5);
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * GET with an on-disk cache. When the budget is exhausted or the upstream fails, a stale cached copy
 * is served (with its date) instead of an error.
 */
export async function cgGet<T>(path: string, ttlMs: number): Promise<Cached<T>> {
  const key = "cg:" + path;
  const fresh = cacheGet<T>(key);
  if (fresh) return { data: fresh.value, fetchedAt: fresh.fetchedAt, fromCache: true, stale: false };
  if (budgetLeft() <= 0) {
    const stale = cacheGet<T>(key, true);
    if (stale) return { data: stale.value, fetchedAt: stale.fetchedAt, fromCache: true, stale: true };
    throw new CoinGeckoError("CoinGecko call budget exhausted and no cached copy", 503, endpointTemplate(path));
  }
  try {
    const data = (await rawGet(path)) as T;
    cacheSet(key, data, ttlMs);
    return { data, fetchedAt: Date.now(), fromCache: false, stale: false };
  } catch (e) {
    const stale = cacheGet<T>(key, true);
    if (stale && !(e instanceof CoinGeckoError && e.status === 404)) {
      return { data: stale.value, fetchedAt: stale.fetchedAt, fromCache: true, stale: true };
    }
    throw e;
  }
}

export const TTL = {
  minute: 60_000,
  fiveMin: 5 * 60_000,
  tenMin: 10 * 60_000,
  hour: 60 * 60_000,
  day: 24 * 60 * 60_000,
  forever: 3650 * 24 * 60 * 60_000,
};

// ---------- typed endpoint helpers (network = solana) ----------
const NET = "/onchain/networks/solana";

export interface CgTokenAttrs {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  image_url: string | null;
  coingecko_coin_id: string | null;
  total_supply: string | null;
  normalized_total_supply: string | null;
  price_usd: string | null;
  fdv_usd: string | null;
  market_cap_usd: string | null;
  total_reserve_in_usd: string | null;
  volume_usd: { h24: string | null };
  launchpad_details?: {
    graduation_percentage: number | null;
    completed: boolean | null;
    completed_at: string | null;
    migrated_destination_pool_address: string | null;
  } | null;
}

export interface CgTokenInfoAttrs {
  holders?: { count: number | null; distribution_percentage: Record<string, string> | null; last_updated: string | null } | null;
  gt_score: number | null;
  mint_authority: string | null;
  freeze_authority: string | null;
  developer_address?: string | null;
  developer_holding_percentage?: string | null;
  is_honeypot?: string | boolean | null;
  launchpad_details?: CgTokenAttrs["launchpad_details"];
  twitter_handle?: string | null;
  websites?: string[];
}

export interface CgHolder {
  rank: number;
  address: string;
  label: string | null;
  amount: string;
  percentage: string;
  value: string | null;
  average_buy_price_usd: string | null;
  total_buy_count: number | null;
  total_sell_count: number | null;
  unrealized_pnl_usd: string | null;
  unrealized_pnl_percentage: string | null;
  realized_pnl_usd: string | null;
}

export interface CgPool {
  id: string;
  attributes: {
    address: string;
    name: string;
    pool_created_at: string | null;
    reserve_in_usd: string | null;
    fdv_usd: string | null;
    volume_usd: Record<string, string | null>;
    transactions?: Record<string, { buys: number; sells: number }>;
  };
  relationships: {
    dex: { data: { id: string } };
    base_token: { data: { id: string } };
    quote_token: { data: { id: string } };
  };
}

export interface CgTrade {
  attributes: {
    block_number: number;
    block_timestamp: string;
    tx_hash: string;
    tx_from_address: string;
    kind: "buy" | "sell";
    volume_in_usd: string;
    pool_dex?: string;
    pool_address?: string;
    from_token_amount: string;
    to_token_amount: string;
  };
}

export interface CgTransfer {
  attributes: {
    block_number: number;
    block_timestamp: string;
    tx_hash: string;
    direction: "in" | "out";
    token_address: string;
    amount: string;
    from_address: string;
    to_address: string;
  };
}

export const cg = {
  token: (mint: string) => cgGet<{ data: { attributes: CgTokenAttrs } }>(`${NET}/tokens/${mint}`, TTL.fiveMin),
  info: (mint: string) => cgGet<{ data: { attributes: CgTokenInfoAttrs } }>(`${NET}/tokens/${mint}/info`, TTL.tenMin),
  topHolders: (mint: string) =>
    cgGet<{ data: { attributes: { last_updated_at: string; holders: CgHolder[] } } }>(
      `${NET}/tokens/${mint}/top_holders?holders=40&include_pnl_details=true`,
      TTL.tenMin,
    ),
  pools: (mint: string) => cgGet<{ data: CgPool[] }>(`${NET}/tokens/${mint}/pools?include=dex`, TTL.tenMin),
  holdersChart: (mint: string) =>
    cgGet<{ data: { attributes: { token_holders_list: [string, number][] } } }>(
      `${NET}/tokens/${mint}/holders_chart?days=30`,
      TTL.hour,
    ),
  ohlcv: (mint: string, timeframe: "day" | "hour" = "hour", aggregate = 4, limit = 180) =>
    cgGet<{ data: { attributes: { ohlcv_list: [number, number, number, number, number, number][] } } }>(
      `${NET}/tokens/${mint}/ohlcv/${timeframe}?aggregate=${aggregate}&limit=${limit}`,
      TTL.tenMin,
    ),
  tradesRange: (mint: string, from: number, to: number, cursor?: string) =>
    cgGet<{ data: CgTrade[]; meta?: { next_cursor?: string | null } }>(
      `${NET}/tokens/${mint}/trades/range?from=${from}&to=${to}&per_page=300${cursor ? `&cursor=${cursor}` : ""}`,
      TTL.forever, // a closed past window never changes
    ),
  trades: (mint: string, period: "1d" | "7d" | "30d", cursor?: string) =>
    cgGet<{ data: CgTrade[]; meta?: { next_cursor?: string | null } }>(
      `${NET}/tokens/${mint}/trades?trading_period=${period}&per_page=300${cursor ? `&cursor=${cursor}` : ""}`,
      TTL.tenMin,
    ),
  walletTransfers: (wallet: string, mint: string, from: string, to: string) =>
    cgGet<{ data: CgTransfer[]; meta?: { next_cursor?: string | null } }>(
      `${NET}/wallets/${wallet}/transfers?token=${mint}&from=${from}&to=${to}&per_page=300`,
      TTL.hour,
    ),
  walletTrades: (wallet: string, mint: string) =>
    cgGet<{ data: CgTrade[]; meta?: { next_cursor?: string | null } }>(
      `${NET}/wallets/${wallet}/trades?token=${mint}&per_page=300`,
      TTL.hour,
    ),
  walletBalances: (wallet: string) =>
    cgGet<{
      data: { attributes: { total_value_usd: string; balances: { address: string; name: string; symbol: string; value_usd: string | null; balance: string; token_type: string }[] } };
    }>(`/onchain/wallets/${wallet}/balances?networks=solana&per_page=100`, TTL.fiveMin),
  search: (query: string) =>
    cgGet<{ data: CgPool[]; included?: { id: string; type: string; attributes: { address: string; name: string; symbol: string } }[] }>(
      `/onchain/search/pools?query=${encodeURIComponent(query)}&network=solana&include=base_token`,
      TTL.tenMin,
    ),
  megafilter: (query: string, page: number) =>
    cgGet<{ data: CgPool[]; included?: { id: string; type: string; attributes: { address: string; name: string; symbol: string; coingecko_coin_id: string | null } }[] }>(
      `/onchain/pools/megafilter?${query}&page=${page}`,
      TTL.hour,
    ),
  key: () =>
    cgGet<{ monthly_call_credit: number; current_total_monthly_calls: number; current_remaining_monthly_calls: number; rate_limit_request_per_minute: number }>(
      "/key",
      TTL.tenMin,
    ),
};
