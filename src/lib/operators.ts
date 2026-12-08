// Operators across tokens, engine v1.2 (exploratory, PREREG 8-dic point 4). Tokens whose v1.2 synthetic
// holder bases (largest entity >= 20 of the top-40 person wallets) share a funder, relay, distributor
// (common sender of the token) or member wallet that is neither a registry service nor a multi-token
// trader. Built from stored reports only (no API calls).
import { getDb } from "./db";
import { evaluate, type Report } from "./scan";
import { holderAxis } from "./payload";
import { SYNTHETIC_MIN_WALLETS } from "./analysis";
import { isMultiTokenTrader, isService } from "./engine/v11";

export type LinkRole = "funder" | "relay" | "distributor" | "member";
export interface OperatorToken { mint: string; symbol: string; name: string; entityId: string; wallets: number; pct: number; firstFunding: number | null; lastFunding: number | null; generatedAt: number }
export interface SharedAddress { address: string; roles: LinkRole[]; tokens: string[] }
export interface Operator { id: string; tokens: OperatorToken[]; shared: SharedAddress[]; wallets: number }

let cache: { at: number; byMint: Map<string, Operator>; list: Operator[] } | null = null;

function build() {
  if (cache && Date.now() - cache.at < 300_000) return cache;
  const bases: (OperatorToken & { keys: Map<string, Set<LinkRole>>; members: string[] })[] = [];
  for (const { json } of getDb().prepare("SELECT json FROM reports").all() as { json: string }[]) {
    let rep: Report;
    try { rep = JSON.parse(json) as Report; } catch { continue; }
    const ev = evaluate(rep, { highConfidenceOnly: false, includeNonPersons: false, engine: "v1.2" });
    if (!holderAxis(rep, ev.entities).synthetic) continue;
    const e = [...ev.entities].sort((a, b) => b.members.length - a.members.length)[0];
    if (!e || e.members.length < SYNTHETIC_MIN_WALLETS) continue;
    const by = new Map(rep.holders.map((h) => [h.address, h]));
    const keys = new Map<string, Set<LinkRole>>();
    const add = (a: string, r: LinkRole) => { if (isService(a) || isMultiTokenTrader(a)) return; (keys.get(a) || keys.set(a, new Set()).get(a)!).add(r); };
    const ts: number[] = [];
    for (const m of e.members) {
      add(m, "member");
      const f = by.get(m)?.funding;
      if (!f || f.rootKind !== "wallet") continue;
      if (f.ts) ts.push(f.ts);
      f.hops.forEach((a, i) => add(a, i === f.hops.length - 1 ? "funder" : "relay"));
    }
    const inEntity = new Set(e.members);
    for (const g of ev.groupsUsed) if (g.signal === "S2" && g.via && g.confidence !== "weak" && g.members.some((m) => inEntity.has(m))) add(g.via, "distributor");
    bases.push({
      mint: rep.mint, symbol: rep.token.symbol, name: rep.token.name, entityId: e.id, wallets: e.members.length, pct: e.pct,
      firstFunding: ts.length ? Math.min(...ts) : null, lastFunding: ts.length ? Math.max(...ts) : null, generatedAt: rep.generatedAt, keys, members: e.members,
    });
  }
  const parent = bases.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const owner = new Map<string, number>();
  bases.forEach((b, i) => b.keys.forEach((_, k) => { const j = owner.get(k); if (j === undefined) owner.set(k, i); else parent[find(i)] = find(j); }));
  const comps = new Map<number, number[]>();
  bases.forEach((_, i) => comps.set(find(i), [...(comps.get(find(i)) || []), i]));
  const byMint = new Map<string, Operator>();
  const list: Operator[] = [];
  for (const idx of comps.values()) {
    if (idx.length < 2) continue;
    const bs = idx.map((i) => bases[i]);
    const shared: SharedAddress[] = [];
    const all = new Map<string, { roles: Set<LinkRole>; tokens: Set<string> }>();
    for (const b of bs) for (const [k, rs] of b.keys) { const x = all.get(k) || { roles: new Set(), tokens: new Set() }; rs.forEach((r) => x.roles.add(r)); x.tokens.add(b.mint); all.set(k, x); }
    for (const [a, x] of all) if (x.tokens.size >= 2) shared.push({ address: a, roles: [...x.roles], tokens: [...x.tokens] });
    shared.sort((p, q) => q.tokens.length - p.tokens.length);
    const op: Operator = {
      id: shared[0].address,
      tokens: bs.map(({ keys: _k, members: _m, ...t }) => (void _k, void _m, t)).sort((p, q) => (p.firstFunding ?? 0) - (q.firstFunding ?? 0)),
      shared,
      wallets: new Set(bs.flatMap((b) => b.members)).size,
    };
    list.push(op);
    for (const b of bs) byMint.set(b.mint, op);
  }
  list.sort((a, b) => b.tokens.length - a.tokens.length || b.wallets - a.wallets);
  cache = { at: Date.now(), byMint, list };
  return cache;
}

export const operators = () => build().list;
export const operatorById = (id: string) => build().list.find((o) => o.id === id || o.shared.some((s) => s.address === id)) ?? null;
export const operatorForMint = (mint: string) => build().byMint.get(mint) ?? null;
