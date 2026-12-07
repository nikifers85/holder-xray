// Shared types of the entity engine. Everything here is plain data so the engine stays pure and
// testable: the scanner gathers facts from CoinGecko and Solana RPC, the engine turns them into
// links, entities and metrics.

export type HolderKind = "person" | "lp" | "exchange" | "program" | "burn" | "service";

export interface Pnl {
  avgBuyUsd: number | null;
  buys: number | null;
  sells: number | null;
  unrealizedUsd: number | null;
  unrealizedPct: number | null;
  realizedUsd: number | null;
}

export interface Holder {
  address: string;
  rank: number;
  amount: number;
  pct: number; // % of total supply
  valueUsd: number | null;
  source: "coingecko" | "rpc";
  label: string | null;
  kind: HolderKind;
  kindReason: string;
  pnl: Pnl | null;
  /** First SOL funding, if traced. */
  funding: FundingFact | null;
  fundingStatus: "found" | "unknown" | "unavailable";
  fundingNote?: string;
}

export interface FundingFact {
  funder: string;
  /** Funder after following one-shot bridge wallets (max 2 hops). */
  root: string;
  hops: string[]; // [funder, ...bridges followed]
  rootKind: "wallet" | "service" | "unknown";
  rootNote: string;
  lamports: number;
  ts: number | null;
  signature: string;
}

export interface TokenTransferFact {
  holder: string;
  counterparty: string;
  direction: "in" | "out";
  amount: number;
  ts: number;
  tx: string;
}

export interface TradeFact {
  wallet: string; // tx signer
  block: number;
  ts: number;
  kind: "buy" | "sell";
  volumeUsd: number;
  tx: string;
}

export type Signal = "S1" | "S2" | "S3" | "S4";
export type Confidence = "high" | "medium" | "weak";

export interface Evidence {
  signal: Signal;
  text: string; // plain-language, neutral
  txs: string[]; // signatures (rendered as Solscan links)
  accounts: string[];
}

/** A group of holders tied together by one piece of evidence (a "hyperedge"). */
export interface LinkGroup {
  id: string;
  signal: Signal;
  members: string[]; // holder addresses
  via: string | null; // the shared funder / sender / block, if any
  confidence: Confidence;
  evidence: Evidence;
}

export interface Entity {
  id: string;
  members: string[];
  pct: number;
  amount: number;
  valueUsd: number | null;
  confidence: "high" | "medium" | "single";
  signals: Signal[];
  groups: string[]; // LinkGroup ids that formed it
  economics: EntityEconomics;
  behavior: Behavior;
}

export interface EntityEconomics {
  avgEntryUsd: number | null;
  multiple: number | null; // current price / average entry
  unrealizedUsd: number | null;
  realizedUsd: number | null;
  buys: number | null;
  sells: number | null;
  pnlCoverage: number; // share of the entity's tokens whose PnL CoinGecko reports
}

export type Behavior = { state: "accumulating" | "holding" | "distributing" | "unknown"; basis: string; deltaPct: number | null };

export interface ScanFacts {
  mint: string;
  symbol: string;
  name: string;
  priceUsd: number | null;
  liquidityUsd: number | null;
  totalSupply: number | null;
  holderCount: number | null;
  cgTop10Pct: number | null; // CoinGecko's own "top 10" distribution figure
  holders: Holder[];
  transfers: TokenTransferFact[];
  launchTrades: TradeFact[];
  launchTs: number | null;
  walletTrades: TradeFact[];
  /** Kind of non-holder counterparties (token senders), for the service guard. */
  counterpartyKinds: Record<string, "wallet" | "service" | "bridge" | "unknown">;
  previous: { day: string; amounts: Record<string, number> } | null;
  now: number;
}
