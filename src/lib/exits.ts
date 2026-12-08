// Exit classification (Addendum 8-dic (2) §3): where the tokens went when an entity's balance fell after
// the scan. Source: CoinGecko wallet trades (DEX sells) and wallet transfers, from the scan to now. A
// transfer is never called a sale. Runs in the background job with its own daily call cap.
import { getDb, utcDay } from "./db";
import { budgetLeft, cg } from "./coingecko";
import { evaluate } from "./scan";
import { baselineReport } from "./analysis";
import { currentBalances, type ExitBreakdown } from "./since";

const DAILY_CALLS = Number(process.env.EXITS_DAILY_CG_CALLS || 3000);
const isoMin = (s: number) => new Date(s * 1000).toISOString().slice(0, 16);

function callsToday(): number {
  const r = getDb().prepare("SELECT json FROM snapshots WHERE mint = 'exits:calls' AND day = ?").get(utcDay()) as { json: string } | undefined;
  return r ? Number(r.json) : 0;
}
function addCalls(n: number) {
  getDb().prepare("INSERT INTO snapshots (mint, day, taken_at, json) VALUES ('exits:calls', ?, ?, ?) ON CONFLICT(mint, day) DO UPDATE SET json = CAST(CAST(json AS INTEGER) + ? AS TEXT), taken_at = excluded.taken_at").run(utcDay(), Date.now(), String(n), n);
}

export async function classifyExitsFor(mint: string): Promise<{ calls: number; entities: number } | null> {
  const rep = baselineReport(mint);
  if (!rep) return null;
  const bal = currentBalances(mint, rep.generatedAt);
  if (!bal) return null;
  const by = new Map(rep.holders.map((h) => [h.address, h]));
  const ev = evaluate(rep, { highConfidenceOnly: false, includeNonPersons: false, engine: "v1.2" });
  const scanS = Math.floor(rep.generatedAt / 1000);
  const nowS = Math.floor(Date.now() / 1000);
  const out: Record<string, ExitBreakdown> = {};
  let calls = 0;
  for (const e of ev.entities) {
    const members = new Set(e.members);
    const pools = new Set(rep.holders.filter((h) => h.kind === "lp").map((h) => h.address));
    const hops = new Set(e.members.flatMap((m) => by.get(m)?.funding?.hops || []));
    // Wallets whose balance fell by >= 10 %, or whose balance is no longer visible (left the top holders).
    const moved = e.members.filter((m) => {
      const was = by.get(m)?.amount || 0;
      const now = bal.get(m);
      return was > 0 && (now === null || now < 0.9 * was);
    });
    if (!moved.length) continue;
    const x: ExitBreakdown = { soldOnDex: 0, toPool: 0, toSameEntity: 0, toOwnFundingPath: 0, toLinkedHolders: 0, toOtherWallets: 0, unexplained: 0, recipients: 0, walletsChecked: 0, walletsMoved: moved.length, from: scanS, to: nowS };
    const recipients = new Set<string>();
    for (const w of moved) {
      let sold = 0, sent = 0;
      try {
        // Transfers first (exact token amounts); a sell listed by the trades endpoint counts only when its
        // transaction has no recorded transfer, so nothing is counted twice.
        const tr = await cg.walletTransfers(w, mint, isoMin(scanS), isoMin(nowS));
        if (!tr.fromCache) calls++;
        const t = await cg.walletTrades(w, mint);
        if (!t.fromCache) calls++;
        const trTxs = new Set((tr.data.data || []).map((r) => r.attributes.tx_hash));
        const tradeTxs = new Set<string>();
        for (const r of t.data.data || []) {
          const a = r.attributes;
          if (Date.parse(a.block_timestamp) / 1000 <= scanS) continue;
          tradeTxs.add(a.tx_hash);
          if (a.kind === "sell" && !trTxs.has(a.tx_hash)) sold += Number(a.from_token_amount) || 0;
        }
        for (const r of tr.data.data || []) {
          const a = r.attributes;
          if (a.direction !== "out" || Date.parse(a.block_timestamp) / 1000 <= scanS) continue;
          const to = a.to_address, amt = Number(a.amount) || 0;
          if (!to || to === w) continue;
          // A swap: the transfer goes to a pool, or its transaction is a recorded DEX trade.
          if (pools.has(to) || tradeTxs.has(a.tx_hash)) { sold += amt; if (pools.has(to) && !tradeTxs.has(a.tx_hash)) x.toPool += amt; continue; }
          sent += amt;
          recipients.add(to);
          if (members.has(to)) x.toSameEntity += amt;
          else if (hops.has(to)) x.toOwnFundingPath += amt;
          else if ((by.get(to)?.funding?.hops || []).some((h) => hops.has(h))) x.toLinkedHolders += amt;
          else x.toOtherWallets += amt;
        }
      } catch (err) {
        if (process.env.EXITS_DEBUG) console.log("exits", w.slice(0, 6), (err as Error).message.slice(0, 120));
        continue; // not checked: stays out of walletsChecked
      }
      x.walletsChecked++;
      x.soldOnDex += sold;
      const was = by.get(w)?.amount || 0;
      const now = bal.get(w);
      if (now !== null) x.unexplained += Math.max(0, was - now - sold - sent);
    }
    x.recipients = recipients.size;
    out[e.id] = x;
  }
  getDb().prepare("INSERT INTO snapshots (mint, day, taken_at, json) VALUES (?, ?, ?, ?) ON CONFLICT(mint, day) DO UPDATE SET taken_at = excluded.taken_at, json = excluded.json").run(`${mint}:exits`, utcDay(), Date.now(), JSON.stringify({ at: Date.now(), scanAt: rep.generatedAt, entities: out }));
  addCalls(calls);
  return { calls, entities: Object.keys(out).length };
}

/** One pass per token and day, largest synthetic bases first, under the daily call cap. */
export async function classifyExits(mints: string[], log: (s: string) => void, deadline: number): Promise<void> {
  if (budgetLeft() < 20_000) return;
  const d = getDb();
  let n = 0;
  for (const mint of mints) {
    if (Date.now() > deadline) break;
    if (callsToday() >= DAILY_CALLS) { if (n) log(`exits: ${n} tokens; daily CoinGecko cap for exits reached`); return; }
    if (d.prepare("SELECT 1 FROM snapshots WHERE mint = ? AND day = ?").get(`${mint}:exits`, utcDay())) continue;
    try {
      const r = await classifyExitsFor(mint);
      if (r) n++;
      else d.prepare("INSERT INTO snapshots (mint, day, taken_at, json) VALUES (?, ?, ?, ?) ON CONFLICT(mint, day) DO NOTHING").run(`${mint}:exits`, utcDay(), Date.now(), JSON.stringify({ at: Date.now(), entities: {} }));
    } catch (e) {
      log(`exits ${mint} failed: ${(e as Error).message.slice(0, 100)}`);
    }
  }
  if (n) log(`exits: ${n} tokens classified`);
}
