// Operators across tokens (B3): multi-wallet entities in different tokens are the same operator when they
// share a root funder (S1, after relays) or a member wallet. Built from stored reports only (no API calls).
import { getDb } from "./db";
import { evaluate, type Report } from "./scan";

export interface OperatorEntity { mint: string; symbol: string; name: string; entityId: string; wallets: number; pct: number; roots: string[]; generatedAt: number }
export interface Operator { id: string; addresses: string[]; entities: OperatorEntity[]; tokens: number; wallets: number }

let cache: { at: number; byAddr: Map<string, Operator>; byEntity: Map<string, Operator>; list: Operator[] } | null = null;

function build() {
  if (cache && Date.now() - cache.at < 120_000) return cache;
  const ents: (OperatorEntity & { keys: string[] })[] = [];
  for (const { json } of getDb().prepare("SELECT json FROM reports").all() as { json: string }[]) {
    let rep: Report;
    try { rep = JSON.parse(json) as Report; } catch { continue; }
    const ev = evaluate(rep, { highConfidenceOnly: false, includeNonPersons: false });
    const by = new Map(rep.holders.map((h) => [h.address, h]));
    for (const e of ev.entities.filter((x) => x.members.length >= 2)) {
      const count = new Map<string, number>();
      for (const m of e.members) {
        const f = by.get(m)?.funding;
        if (f && f.rootKind === "wallet") count.set(f.root, (count.get(f.root) || 0) + 1);
      }
      const roots = [...count].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).map(([a]) => a);
      ents.push({ mint: rep.mint, symbol: rep.token.symbol, name: rep.token.name, entityId: e.id, wallets: e.members.length, pct: e.pct, roots, generatedAt: rep.generatedAt, keys: [...roots, ...e.members] });
    }
  }
  // Union-find over entities through shared keys (root addresses or member wallets).
  const parent = ents.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const owner = new Map<string, number>();
  ents.forEach((e, i) => e.keys.forEach((k) => { const j = owner.get(k); if (j === undefined) owner.set(k, i); else parent[find(i)] = find(j); }));
  const comps = new Map<number, number[]>();
  ents.forEach((_, i) => comps.set(find(i), [...(comps.get(find(i)) || []), i]));
  const byAddr = new Map<string, Operator>();
  const byEntity = new Map<string, Operator>();
  const list: Operator[] = [];
  for (const idx of comps.values()) {
    const es = idx.map((i) => ents[i]);
    const addrs = [...new Set(es.flatMap((e) => e.roots))];
    const id = addrs[0] || es[0].keys[0];
    const op: Operator = {
      id, addresses: addrs.length ? addrs : [id],
      entities: es.map(({ keys: _k, ...e }) => (void _k, e)).sort((a, b) => b.pct - a.pct),
      tokens: new Set(es.map((e) => e.mint)).size, wallets: new Set(es.flatMap((e) => e.keys.filter((k) => !e.roots.includes(k)))).size,
    };
    list.push(op);
    for (const e of es) { for (const k of e.keys) byAddr.set(k, op); byEntity.set(`${e.mint}:${e.entityId}`, op); }
  }
  list.sort((a, b) => b.tokens - a.tokens || b.wallets - a.wallets);
  cache = { at: Date.now(), byAddr, byEntity, list };
  return cache;
}

export const operatorByAddress = (addr: string) => build().byAddr.get(addr) ?? null;
export const operatorForEntity = (mint: string, entityId: string) => build().byEntity.get(`${mint}:${entityId}`) ?? null;
/** Operators seen in two or more tokens. */
export const serialOperators = () => build().list.filter((o) => o.tokens >= 2);
