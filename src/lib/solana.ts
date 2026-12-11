import { OFFLINE } from "./dryRun";
import { b58encode, isOnCurve } from "./base58";
import { countCall, kvGet, kvSet } from "./db";
import { recordSpend } from "./spend";

// Server-only Solana RPC client. Helius (if HELIUS_API_KEY is set) unlocks getTransactionsForAddress,
// which finds a wallet's first funding in one call. Any other RPC works for balances and account
// lookups; without Helius, signal S1 (same first funder) is reported as "not available".
// The Helius key is shared with other production bots, so this client never exceeds 5 requests/s.

const MIN_INTERVAL_MS = 200; // 5 req/s
const MAX_RETRIES = 5;
export const SYSTEM_PROGRAM = "11111111111111111111111111111111";
export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

export type RpcMode = "helius" | "custom" | "public";

export function rpcMode(): RpcMode {
  if (process.env.HELIUS_API_KEY) return "helius";
  if (process.env.SOLANA_RPC_URL) return "custom";
  return "public";
}

function rpcUrl(): string {
  if (process.env.HELIUS_API_KEY) return `https://mainnet.helius-rpc.com/?api-key=${process.env.HELIUS_API_KEY}`;
  return process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
}

function scrub(s: string): string {
  let out = s;
  for (const secret of [process.env.HELIUS_API_KEY, process.env.SOLANA_RPC_URL]) if (secret) out = out.split(secret).join("<redacted>");
  return out;
}

export class RpcError extends Error {
  constructor(
    message: string,
    public code?: number,
  ) {
    super(message);
  }
}

// One limiter per process, not per bundled copy of this module (Next.js loads it separately for the jobs,
// the route handlers and the pages; Addendum 11-dic §0).
const lim = (() => {
  const g = globalThis as unknown as { __hxLimiter_sol?: { lastStart: number; chain: Promise<void> } };
  return (g.__hxLimiter_sol ??= { lastStart: 0, chain: Promise.resolve() });
})();
function slot(): Promise<void> {
  const next = lim.chain.then(async () => {
    const wait = lim.lastStart + MIN_INTERVAL_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lim.lastStart = Date.now();
  });
  lim.chain = next.catch(() => {});
  return next;
}

// Helius credits per call (docs, Dec 2026): getTransactionsForAddress 10 (full: 10 per 100 txs),
// DAS and getProgramAccounts 10, everything else 1. Used to estimate spend on the shared key.
export const HELIUS_CREDITS: Record<string, number> = { getTransactionsForAddress: 10, getProgramAccounts: 10, getAsset: 10, getTokenAccounts: 10 };

export async function rpc<T>(method: string, params: unknown[] | Record<string, unknown>): Promise<T> {
  if (OFFLINE) throw new Error("dry run: offline, no Solana RPC");
  let attempt = 0;
  for (;;) {
    await slot();
    countCall(rpcMode() === "helius" ? "helius" : "rpc", method);
    if (rpcMode() === "helius") recordSpend(HELIUS_CREDITS[method] ?? 1, HELIUS_CREDITS);
    let status = 0;
    let body: { result?: T; error?: { code: number; message: string } } | null = null;
    try {
      const res = await fetch(rpcUrl(), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(30_000),
      });
      status = res.status;
      const text = await res.text();
      // "max usage reached" = monthly quota gone: retrying cannot help.
      if (status === 429 && /max usage/i.test(text)) throw new RpcError("RPC quota exhausted", 429);
      try {
        body = JSON.parse(text);
      } catch {
        body = null;
      }
    } catch (e) {
      if (e instanceof RpcError) throw e;
      status = 0;
    }
    const rateLimited = status === 429 || body?.error?.code === -32005;
    const transient = status === 0 || status >= 500 || status === 408;
    if ((rateLimited || transient) && attempt++ < MAX_RETRIES) {
      const base = Math.min(30_000, 1000 * 2 ** (attempt - 1));
      await new Promise((r) => setTimeout(r, base + Math.random() * base * 0.5));
      continue;
    }
    if (body?.error) throw new RpcError(scrub(`${method}: ${body.error.message}`), body.error.code);
    if (!body || status !== 200) throw new RpcError(scrub(`${method}: HTTP ${status}`), status);
    return body.result as T;
  }
}

// ---------- parsed transaction shapes (jsonParsed) ----------
interface ParsedTx {
  blockTime: number | null;
  slot: number;
  transaction: { signatures: string[]; message: { accountKeys: { pubkey: string; signer: boolean }[] } };
  meta: { err: unknown; preBalances: number[]; postBalances: number[] } | null;
}

export type Funding =
  | { status: "found"; funder: string; lamports: number; ts: number | null; signature: string }
  | { status: "unknown"; reason: string }
  | { status: "unavailable"; reason: string };

/**
 * A wallet's first SOL funding: the earliest successful transaction in which its SOL balance goes
 * from 0 to > 0. The funder is that transaction's fee payer. This catches plain transfers,
 * createAccount, and funding through a closed wrapped-SOL account (seen in the wild), which a
 * "system transfer only" parser misses. Cached forever: a first funding never changes.
 */
export async function firstFunding(wallet: string): Promise<Funding> {
  const cached = kvGet<Funding>("wallet_funding", wallet);
  if (cached) return cached;
  if (rpcMode() !== "helius") return { status: "unavailable", reason: "needs an RPC with getTransactionsForAddress (Helius)" };
  const res = await rpc<{ data: ParsedTx[] }>("getTransactionsForAddress", [
    wallet,
    { transactionDetails: "full", encoding: "jsonParsed", maxSupportedTransactionVersion: 1, sortOrder: "asc", limit: 10 },
  ]);
  let out: Funding = { status: "unknown", reason: res.data.length ? "no SOL inflow in its first 10 transactions" : "no transactions" };
  for (const tx of res.data) {
    if (!tx.meta || tx.meta.err) continue;
    const keys = tx.transaction.message.accountKeys;
    const i = keys.findIndex((k) => k.pubkey === wallet);
    if (i < 0) continue;
    if (tx.meta.preBalances[i] === 0 && tx.meta.postBalances[i] > 0) {
      const payer = keys[0].pubkey;
      out =
        payer === wallet
          ? { status: "unknown", reason: "first SOL arrived in a transaction it paid for itself" }
          : { status: "found", funder: payer, lamports: tx.meta.postBalances[i], ts: tx.blockTime, signature: tx.transaction.signatures[0] };
      break;
    }
  }
  kvSet("wallet_funding", wallet, out);
  return out;
}

export type AddressKind = "wallet" | "bridge" | "hub" | "program" | "program_owned" | "unknown";

export interface AddressProfile {
  kind: AddressKind;
  sigs: number; // signatures seen in one page (max 1000)
  spanDays: number | null;
  owner: string | null;
  /** Time of its first transaction, when its whole history fits in one page (< 1000 signatures). */
  firstTs: number | null;
}

/**
 * What an address is, from cheap RPC facts:
 * - program: executable account; program_owned: a PDA (off-curve) or an account owned by a program;
 * - hub: 1000 signatures within 3 days (exchange hot wallet, bot, distributor service): never a link;
 * - bridge: <= 5 signatures in its whole life (a one-shot pass-through wallet): followed one more hop;
 * - wallet: everything else.
 */
export async function addressProfile(address: string): Promise<AddressProfile> {
  const cached = kvGet<AddressProfile & { at: number }>("address_kind", address);
  if (cached && "firstTs" in cached && (cached.kind !== "wallet" || Date.now() - cached.at < 3 * 864e5)) return cached;
  let owner: string | null = null;
  let kind: AddressKind = "wallet";
  if (!isOnCurve(address)) kind = "program_owned";
  const info = await rpc<{ value: { owner: string; executable: boolean } | null }>("getAccountInfo", [address, { encoding: "base64", dataSlice: { offset: 0, length: 0 } }]);
  if (info.value) {
    owner = info.value.owner;
    if (info.value.executable) kind = "program";
    else if (owner !== SYSTEM_PROGRAM) kind = "program_owned";
  }
  const sigs = await rpc<{ blockTime: number | null }[]>("getSignaturesForAddress", [address, { limit: 1000 }]);
  let spanDays: number | null = null;
  if (sigs.length >= 2 && sigs[0].blockTime && sigs[sigs.length - 1].blockTime) {
    spanDays = (sigs[0].blockTime! - sigs[sigs.length - 1].blockTime!) / 86400;
  }
  if (kind === "wallet") {
    if (sigs.length >= 1000 && spanDays !== null && spanDays < 3) kind = "hub";
    else if (sigs.length <= 5) kind = "bridge";
  }
  const firstTs = sigs.length && sigs.length < 1000 ? sigs[sigs.length - 1].blockTime ?? null : null;
  const out = { kind, sigs: sigs.length, spanDays, owner, firstTs };
  kvSet("address_kind", address, { ...out, at: Date.now() });
  return out;
}

/** When the mint first appeared on chain (Helius only), used to place the launch window. */
export async function mintCreatedAt(mint: string): Promise<number | null> {
  if (rpcMode() !== "helius") return null;
  const res = await rpc<{ data: { blockTime: number | null }[] }>("getTransactionsForAddress", [
    mint,
    { transactionDetails: "signatures", sortOrder: "asc", limit: 1 },
  ]);
  return res.data[0]?.blockTime ?? null;
}

/** Token balance of an owner for one mint, summed over all its token accounts (ui amount). */
export async function ownerBalance(owner: string, mint: string): Promise<number> {
  const res = await rpc<{ value: { account: { data: { parsed: { info: { tokenAmount: { uiAmountString: string } } } } } }[] }>(
    "getTokenAccountsByOwner",
    [owner, { mint }, { encoding: "jsonParsed" }],
  );
  return res.value.reduce((s, a) => s + Number(a.account.data.parsed.info.tokenAmount.uiAmountString), 0);
}

/** Owner program + executable flag for up to 100 addresses at once. */
export async function accountOwners(addresses: string[]): Promise<Map<string, { owner: string; executable: boolean } | null>> {
  const out = new Map<string, { owner: string; executable: boolean } | null>();
  for (let i = 0; i < addresses.length; i += 100) {
    const batch = addresses.slice(i, i + 100);
    const res = await rpc<{ value: ({ owner: string; executable: boolean } | null)[] }>("getMultipleAccounts", [
      batch,
      { encoding: "base64", dataSlice: { offset: 0, length: 0 } },
    ]);
    batch.forEach((a, j) => out.set(a, res.value[j]));
  }
  return out;
}

/**
 * Top holders straight from chain: every token account of the mint (owner + raw amount only, via
 * dataSlice), aggregated by owner. Only used for small tokens (callers cap by holder count).
 */
export async function topHoldersFromChain(mint: string, decimals: number, limit = 100): Promise<{ owner: string; amount: number }[]> {
  return (await allHoldersFromChain(mint, decimals)).slice(0, limit);
}

/** Every owner with a non-zero balance of the mint, largest first (one getProgramAccounts call). */
export async function allHoldersFromChain(mint: string, decimals: number): Promise<{ owner: string; amount: number }[]> {
  const mintInfo = await rpc<{ value: { owner: string } | null }>("getAccountInfo", [mint, { encoding: "base64", dataSlice: { offset: 0, length: 0 } }]);
  const program = mintInfo.value?.owner;
  if (program !== TOKEN_PROGRAM && program !== TOKEN_2022) throw new RpcError("not an SPL mint");
  const filters: unknown[] = [{ memcmp: { offset: 0, bytes: mint } }];
  if (program === TOKEN_PROGRAM) filters.push({ dataSize: 165 });
  const accounts = await rpc<{ account: { data: [string, string] } }[]>("getProgramAccounts", [
    program,
    { encoding: "base64", dataSlice: { offset: 32, length: 40 }, filters },
  ]);
  const sums = new Map<string, bigint>();
  for (const a of accounts) {
    const buf = Buffer.from(a.account.data[0], "base64");
    if (buf.length < 40) continue;
    const owner = b58encode(buf.subarray(0, 32));
    const amount = buf.readBigUInt64LE(32);
    if (amount === 0n) continue;
    sums.set(owner, (sums.get(owner) || 0n) + amount);
  }
  const scale = 10 ** decimals;
  return [...sums.entries()]
    .sort((a, b) => (b[1] > a[1] ? 1 : b[1] < a[1] ? -1 : 0))
    .map(([owner, amt]) => ({ owner, amount: Number(amt) / scale }));
}
