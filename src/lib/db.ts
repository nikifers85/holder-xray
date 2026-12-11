import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

// One SQLite file on disk (a Railway volume in production). node:sqlite is built into Node >= 22.13,
// so there is no native module to compile.

let db: DatabaseSync | null = null;

export function dataDir(): string {
  return process.env.DATA_DIR || path.join(process.cwd(), ".data");
}

export function getDb(): DatabaseSync {
  if (db) return db;
  const dir = dataDir();
  fs.mkdirSync(dir, { recursive: true });
  db = new DatabaseSync(path.join(dir, "holder-xray.sqlite"));
  db.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
  migrate(db);
  return db;
}

function migrate(d: DatabaseSync) {
  d.exec(`
    CREATE TABLE IF NOT EXISTS http_cache (
      key TEXT PRIMARY KEY, body TEXT NOT NULL, fetched_at INTEGER NOT NULL, expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS api_calls (
      provider TEXT NOT NULL, day TEXT NOT NULL, endpoint TEXT NOT NULL, calls INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (provider, day, endpoint)
    );
    -- First SOL funding of a wallet never changes: cached forever.
    CREATE TABLE IF NOT EXISTS wallet_funding (
      wallet TEXT PRIMARY KEY, json TEXT NOT NULL, fetched_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS address_kind (
      address TEXT PRIMARY KEY, json TEXT NOT NULL, fetched_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS reports (
      mint TEXT PRIMARY KEY, json TEXT NOT NULL, created_at INTEGER NOT NULL
    );
    -- Covering index for the home listing's fingerprint (COUNT, MAX, SUM of created_at): read without the JSON.
    CREATE INDEX IF NOT EXISTS reports_created_at ON reports (created_at);
    CREATE TABLE IF NOT EXISTS report_history (
      mint TEXT NOT NULL, day TEXT NOT NULL, json TEXT NOT NULL, created_at INTEGER NOT NULL,
      PRIMARY KEY (mint, day)
    );
    CREATE TABLE IF NOT EXISTS cohort (
      mint TEXT PRIMARY KEY, grp TEXT NOT NULL, json TEXT NOT NULL, frozen_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS snapshots (
      mint TEXT NOT NULL, day TEXT NOT NULL, taken_at INTEGER NOT NULL, json TEXT NOT NULL,
      PRIMARY KEY (mint, day)
    );
    -- Fingerprint of the study data (MAX(taken_at)) without reading the JSON of every row (11-dic (e) §1).
    CREATE INDEX IF NOT EXISTS snapshots_taken_at ON snapshots (taken_at);
    CREATE TABLE IF NOT EXISTS scan_quota (
      day TEXT NOT NULL, who TEXT NOT NULL, scans INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, who)
    );
    -- Helius credits by who asked for them: "jobs" (job tick) or "visitors" (11-dic (e) §6).
    CREATE TABLE IF NOT EXISTS credit_split (
      day TEXT NOT NULL, who TEXT NOT NULL, credits INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, who)
    );
    CREATE TABLE IF NOT EXISTS job_runs (
      job TEXT NOT NULL, day TEXT NOT NULL, started_at INTEGER NOT NULL, finished_at INTEGER,
      status TEXT NOT NULL, detail TEXT, PRIMARY KEY (job, day)
    );
  `);
}

export function utcDay(ts = Date.now()): string {
  return new Date(ts).toISOString().slice(0, 10);
}

export function countCall(provider: string, endpoint: string) {
  getDb()
    .prepare(
      `INSERT INTO api_calls (provider, day, endpoint, calls) VALUES (?, ?, ?, 1)
       ON CONFLICT(provider, day, endpoint) DO UPDATE SET calls = calls + 1`,
    )
    .run(provider, utcDay(), endpoint);
}

export function callTotals(provider: string): { total: number; today: number } {
  const d = getDb();
  const total = d.prepare("SELECT COALESCE(SUM(calls),0) AS n FROM api_calls WHERE provider = ?").get(provider) as { n: number };
  const today = d
    .prepare("SELECT COALESCE(SUM(calls),0) AS n FROM api_calls WHERE provider = ? AND day = ?")
    .get(provider, utcDay()) as { n: number };
  return { total: Number(total.n), today: Number(today.n) };
}

export function cacheGet<T>(key: string, allowStale = false): { value: T; fetchedAt: number; stale: boolean } | null {
  const row = getDb().prepare("SELECT body, fetched_at, expires_at FROM http_cache WHERE key = ?").get(key) as
    | { body: string; fetched_at: number; expires_at: number }
    | undefined;
  if (!row) return null;
  const stale = row.expires_at < Date.now();
  if (stale && !allowStale) return null;
  return { value: JSON.parse(row.body) as T, fetchedAt: Number(row.fetched_at), stale };
}

export function cacheSet(key: string, value: unknown, ttlMs: number) {
  const now = Date.now();
  getDb()
    .prepare(
      `INSERT INTO http_cache (key, body, fetched_at, expires_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET body = excluded.body, fetched_at = excluded.fetched_at, expires_at = excluded.expires_at`,
    )
    .run(key, JSON.stringify(value), now, now + ttlMs);
}

export function kvGet<T>(table: "wallet_funding" | "address_kind", key: string): T | null {
  const col = table === "wallet_funding" ? "wallet" : "address";
  const row = getDb().prepare(`SELECT json FROM ${table} WHERE ${col} = ?`).get(key) as { json: string } | undefined;
  return row ? (JSON.parse(row.json) as T) : null;
}

export function kvSet(table: "wallet_funding" | "address_kind", key: string, value: unknown) {
  const col = table === "wallet_funding" ? "wallet" : "address";
  getDb()
    .prepare(
      `INSERT INTO ${table} (${col}, json, fetched_at) VALUES (?, ?, ?)
       ON CONFLICT(${col}) DO UPDATE SET json = excluded.json, fetched_at = excluded.fetched_at`,
    )
    .run(key, JSON.stringify(value), Date.now());
}

/** Estimated Helius credits spent today (per-method weights; 1 credit by default). */
export function heliusCreditsToday(weights: Record<string, number>): number {
  const rows = getDb().prepare("SELECT endpoint, calls FROM api_calls WHERE provider = 'helius' AND day = ?").all(utcDay()) as { endpoint: string; calls: number }[];
  return rows.reduce((s, r) => s + Number(r.calls) * (weights[r.endpoint] ?? 1), 0);
}
