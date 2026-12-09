// Engine v1.1 (8-dic, after the external review). A transform on the stored facts and the v1 link
// groups: v1 code is not changed, so the registered v1 results stay reproducible.
//  1. Service registry (data/services.json): a listed service never joins wallets, at any hop, and
//     holder wallets of a listed exchange or service are non-person.
//  2. S1 by direct funding merges only if the funder is not a service, every funded wallet was new
//     (that funding was its first transaction) and the fundings fall within 24 h. Otherwise the
//     link is weak: drawn on the map, never merged. S1 through relays is unchanged.
//  3. Multi-token traders (top 40 of >= 10 scanned tokens) may join an entity inside one token,
//     but never connect tokens (see operatorsV11).
import fs from "node:fs";
import path from "node:path";
import { buildLinkGroups, S1_HIGH_WINDOW_S } from "./links";
import type { Holder, LinkGroup, ScanFacts } from "./types";

export const ENGINE_V11 = "v1.1";

export interface Registry {
  services: {
    address: string;
    label: string;
    category: "exchange" | "service" | "issuer" | "inferred";
    source: string;
    /** "annotation": inferred, shown as a note, never changes the engine (Addendum 9-dic §1). */
    effect?: "engine" | "annotation";
    sourceUrl?: string;
  }[];
  multiTokenTraders: { address: string; tokens: number }[];
  rules: Record<string, unknown>;
}

let reg: {
  data: Registry;
  services: Map<string, { label: string; category: string }>;
  annotations: Map<string, { label: string; source: string }>;
  traders: Set<string>;
} | null = null;
let fresh: Map<string, boolean | null> | null = null;

function root(...p: string[]) {
  return path.join(process.cwd(), ...p);
}

export function registry() {
  if (!reg) {
    const data = JSON.parse(fs.readFileSync(root("data", "services.json"), "utf8")) as Registry;
    const engine = data.services.filter((s) => s.effect !== "annotation");
    const notes = data.services.filter((s) => s.effect === "annotation");
    reg = {
      data,
      services: new Map(engine.map((s) => [s.address, s])),
      annotations: new Map(notes.map((s) => [s.address, s])),
      traders: new Set(data.multiTokenTraders.map((t) => t.address)),
    };
  }
  return reg;
}

/** true / false when known whether the wallet's first SOL funding was its first transaction. */
export function firstActivity(wallet: string): boolean | null {
  if (!fresh) {
    const f = root("data", "v11", "first-activity.json");
    const w = fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")) as { wallets: Record<string, { new: boolean | null }> }).wallets : {};
    fresh = new Map(Object.entries(w).map(([a, x]) => [a, x.new]));
  }
  return fresh.get(wallet) ?? null;
}

/** Tests only: replace the stored "new wallet" flags. */
export function setFirstActivityForTests(m: Record<string, boolean | null>) {
  fresh = new Map(Object.entries(m));
}

export const isService = (a: string) => registry().services.has(a);
/** Inferred registry note for an address (no engine effect), e.g. "issuer-like allocation pattern, inferred". */
export const annotationOf = (a: string) => registry().annotations.get(a) ?? null;
export const isMultiTokenTrader = (a: string) => registry().traders.has(a);

/** Facts as engine v1.1 sees them: registry wallets are non-person, funding through a service is cut. */
export function factsV11(facts: ScanFacts): ScanFacts {
  const r = registry();
  const holders: Holder[] = facts.holders.map((h) => {
    const s = r.services.get(h.address);
    let out: Holder = h;
    if (s && h.kind === "person") out = { ...out, kind: s.category === "exchange" ? "exchange" : "service", kindReason: `${s.label} (service registry v1.1)` };
    const f = out.funding;
    // Issuer allocation (registry, control-group review 8-dic): the wallet is not an independent holder.
    const iss = f?.hops.map((x) => r.services.get(x)).find((x) => x?.category === "issuer");
    if (iss && out.kind === "person") out = { ...out, kind: "service", kindReason: `${iss.label} (service registry)` };
    if (f && f.rootKind === "wallet") {
      const svc = f.hops.find((x) => r.services.has(x));
      if (svc) out = { ...out, funding: { ...f, rootKind: "service", rootNote: `${r.services.get(svc)!.label} (service registry v1.1)` } };
    }
    return out;
  });
  const counterpartyKinds = { ...facts.counterpartyKinds };
  for (const a of Object.keys(counterpartyKinds)) if (r.services.has(a)) counterpartyKinds[a] = "service";
  return { ...facts, holders, counterpartyKinds };
}

/**
 * Link groups of engine v1.1. S1 is rebuilt from the funding facts; S2-S4 come from the groups stored
 * at scan time (the same rules), minus any group through a registry service and minus registry wallets.
 */
export function groupsV11(factsIn: ScanFacts, stored: LinkGroup[]): LinkGroup[] {
  const facts = factsV11(factsIn);
  const r = registry();
  const v1 = [
    ...buildLinkGroups(facts).filter((g) => g.signal === "S1"),
    ...stored
      .filter((g) => g.signal !== "S1" && !(g.via && r.services.has(g.via)))
      .map((g) => ({ ...g, members: g.members.filter((m) => !r.services.has(m)) }))
      .filter((g) => g.members.length >= 2),
  ];
  const byAddr = new Map(facts.holders.map((h) => [h.address, h]));
  const out: LinkGroup[] = [];
  for (const g of v1) {
    if (g.signal !== "S1") {
      out.push(g);
      continue;
    }
    const fundees = g.members.filter((m) => byAddr.get(m)?.funding?.root === g.via);
    const rootHolder = g.members.filter((m) => !fundees.includes(m));
    const ts = (m: string) => byAddr.get(m)!.funding!.ts;
    const relayed = fundees.filter((m) => byAddr.get(m)!.funding!.hops.length > 1);
    const direct = fundees.filter((m) => byAddr.get(m)!.funding!.hops.length === 1);
    // New direct-funded wallets, cut into 24 h windows (greedy from the earliest funding).
    const fresh = direct.filter((m) => firstActivity(m) === true && ts(m) !== null).sort((x, y) => ts(x)! - ts(y)!);
    const clusters: string[][] = [];
    for (const m of fresh) {
      const c = clusters[clusters.length - 1];
      if (c && ts(m)! - ts(c[0])! <= S1_HIGH_WINDOW_S) c.push(m);
      else clusters.push([m]);
    }
    const strongSets: string[][] = [];
    if (relayed.length) strongSets.push([...relayed]);
    for (const c of clusters) if (c.length >= 2) strongSets.push(c);
    if (rootHolder.length) {
      if (strongSets.length) strongSets.sort((x, y) => y.length - x.length)[0].push(...rootHolder);
      else if (clusters.length) strongSets.push([...clusters.sort((x, y) => y.length - x.length)[0], ...rootHolder]);
    }
    const strongAll = new Set(strongSets.flat());
    strongSets.forEach((set, i) => {
      if (set.length < 2) return;
      const st = set.filter((m) => !rootHolder.includes(m)).map(ts);
      const high = st.every((t) => t !== null) && Math.max(...(st as number[])) - Math.min(...(st as number[])) <= S1_HIGH_WINDOW_S;
      out.push({ ...g, id: i ? `${g.id}.${i}` : g.id, members: set, confidence: high ? "high" : "medium" });
    });
    const rest = g.members.filter((m) => !strongAll.has(m));
    if (rest.length) {
      const notNew = direct.filter((m) => firstActivity(m) !== true).length;
      out.push(weak(g, strongAll.size ? [...rest, [...strongAll][0]] : rest, notNew));
    }
  }
  return out;
}

function weak(g: LinkGroup, members: string[], notNew: number): LinkGroup {
  return {
    ...g,
    id: `${g.id}w`,
    members,
    confidence: "weak",
    evidence: {
      ...g.evidence,
      text:
        g.evidence.text +
        ` Weak link (engine v1.1): direct funding merges only when every funded wallet was new and the fundings fall within 24 h` +
        (notNew > 0 ? `; ${notNew} of these wallets had activity before that funding (or it could not be checked).` : "; the fundings span more than 24 h."),
    },
  };
}

// ---- Engine v1.2 (8-dic, Addendum 8-dic (2)) ----
// A signal merges wallets on its own only if its audited precision is >= 0.9: S1 (relays; direct funding of
// new wallets within 24 h). S2 and S3 alone become weak (drawn, never merged). S3 never counts for a
// multi-token trader. Two independent signals (S3 and S4 are not independent of each other) merge only
// if their audited precision is >= 0.9: TWO_SIGNAL_MERGE records the result of that audit (docs/AUDIT-v1.2.md).
export const ENGINE_V12 = "v1.2";
export const TWO_SIGNAL_MERGE = true;

export function groupsV12(factsIn: ScanFacts, stored: LinkGroup[]): LinkGroup[] {
  const out: LinkGroup[] = [];
  for (const g of groupsV11(factsIn, stored)) {
    if (g.signal === "S3") {
      const members = g.members.filter((m) => !isMultiTokenTrader(m));
      if (members.length >= 2) out.push({ ...g, members, confidence: "weak" });
      continue;
    }
    if (g.signal === "S2") {
      out.push({ ...g, confidence: "weak" });
      continue;
    }
    out.push(g);
  }
  return out;
}

/** Pairs of signals that corroborate each other in v1.2. */
export function corroborateV12(a: LinkGroup, b: LinkGroup): boolean {
  if (!TWO_SIGNAL_MERGE) return false;
  const pair = [a.signal, b.signal].sort().join("+");
  return pair !== "S3+S4";
}
