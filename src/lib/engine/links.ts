import type { Confidence, Holder, LinkGroup, ScanFacts, Signal } from "./types";

// Turns raw on-chain facts into evidence groups. Rules (see /method):
// S1 same first SOL funder (after one-shot bridges), never a service. High if all fundings fall within 24 h.
// S2 direct token transfers between holders, or a common non-service sender of the token. Medium.
// S3 bought in the launch block (or the next one). Medium.
// S4 traded in the same block and direction >= 3 times. Weak: drawn, never merges on its own.

export const S1_HIGH_WINDOW_S = 24 * 3600;
export const S4_MIN_COINCIDENCES = 3;
export const LAUNCH_BLOCK_SPAN = 1; // launch block + next block
const MAX_EVIDENCE_TXS = 25;

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
const isoMin = (ts: number) => new Date(ts * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC";

function personSet(holders: Holder[]): Set<string> {
  return new Set(holders.filter((h) => h.kind === "person").map((h) => h.address));
}

export function buildLinkGroups(facts: ScanFacts): LinkGroup[] {
  const persons = personSet(facts.holders);
  const byAddr = new Map(facts.holders.map((h) => [h.address, h]));
  const groups: LinkGroup[] = [];
  let n = 0;
  const id = (s: Signal) => `${s}-${++n}`;

  // ---- S1: same root funder ----
  const byRoot = new Map<string, Holder[]>();
  for (const h of facts.holders) {
    if (h.kind !== "person" || !h.funding || h.funding.rootKind !== "wallet") continue;
    const list = byRoot.get(h.funding.root) || [];
    list.push(h);
    byRoot.set(h.funding.root, list);
  }
  for (const [root, fundees] of byRoot) {
    const members = fundees.map((h) => h.address);
    if (persons.has(root) && !members.includes(root)) members.push(root);
    if (members.length < 2) continue;
    const ts = fundees.map((h) => h.funding!.ts).filter((t): t is number => t !== null);
    const span = ts.length === fundees.length && ts.length > 0 ? Math.max(...ts) - Math.min(...ts) : null;
    const confidence: Confidence = span !== null && span <= S1_HIGH_WINDOW_S ? "high" : "medium";
    const viaBridges = fundees.some((h) => h.funding!.hops.length > 1);
    const rootIsHolder = persons.has(root);
    const when = ts.length ? (span! <= 3600 * 2 ? ` around ${isoMin(Math.min(...ts))}` : ` between ${isoMin(Math.min(...ts))} and ${isoMin(Math.max(...ts))}`) : "";
    groups.push({
      id: id("S1"),
      signal: "S1",
      members,
      via: root,
      confidence,
      evidence: {
        signal: "S1",
        text:
          `${fundees.length} holder wallet${fundees.length === 1 ? "" : "s"} received ${fundees.length === 1 ? "its" : "their"} first SOL from ${rootIsHolder ? "holder " : ""}${short(root)}` +
          `${viaBridges ? " (through relay wallets that forwarded the SOL within minutes)" : ""}${when}.`,
        txs: fundees.map((h) => h.funding!.signature).slice(0, MAX_EVIDENCE_TXS),
        accounts: [root, ...new Set(fundees.flatMap((h) => h.funding!.hops))].slice(0, MAX_EVIDENCE_TXS),
      },
    });
  }

  // ---- S2: token transfers ----
  const pairSeen = new Set<string>();
  const bySender = new Map<string, { holder: string; tx: string; amount: number; ts: number }[]>();
  for (const t of facts.transfers) {
    if (!persons.has(t.holder)) continue;
    if (persons.has(t.counterparty)) {
      const key = [t.holder, t.counterparty].sort().join("|");
      if (pairSeen.has(key)) continue;
      pairSeen.add(key);
      const [from, to] = t.direction === "out" ? [t.holder, t.counterparty] : [t.counterparty, t.holder];
      groups.push({
        id: id("S2"),
        signal: "S2",
        members: [from, to],
        via: null,
        confidence: "medium",
        evidence: {
          signal: "S2",
          text: `${short(from)} sent ${fmtAmt(t.amount)} ${facts.symbol} directly to ${short(to)} on ${isoMin(t.ts)}.`,
          txs: [t.tx],
          accounts: [from, to],
        },
      });
      continue;
    }
    if (t.direction !== "in") continue;
    const kind = facts.counterpartyKinds[t.counterparty];
    if (kind !== "wallet" && kind !== "bridge") continue; // never through a pool, program or service
    const list = bySender.get(t.counterparty) || [];
    if (!list.some((x) => x.holder === t.holder)) list.push({ holder: t.holder, tx: t.tx, amount: t.amount, ts: t.ts });
    bySender.set(t.counterparty, list);
  }
  for (const [sender, recv] of bySender) {
    if (recv.length < 2) continue;
    groups.push({
      id: id("S2"),
      signal: "S2",
      members: recv.map((r) => r.holder),
      via: sender,
      confidence: "medium",
      evidence: {
        signal: "S2",
        text: `${recv.length} holder wallets received ${facts.symbol} from the same wallet ${short(sender)} (not a pool, program or exchange).`,
        txs: recv.map((r) => r.tx).slice(0, MAX_EVIDENCE_TXS),
        accounts: [sender],
      },
    });
  }

  // ---- S3: launch-block buyers ----
  const buys = facts.launchTrades.filter((t) => t.kind === "buy");
  if (buys.length) {
    const firstBlock = Math.min(...buys.map((t) => t.block));
    const inBundle = buys.filter((t) => t.block <= firstBlock + LAUNCH_BLOCK_SPAN && persons.has(t.wallet));
    const wallets = [...new Set(inBundle.map((t) => t.wallet))];
    if (wallets.length >= 2) {
      groups.push({
        id: id("S3"),
        signal: "S3",
        members: wallets,
        via: `block ${firstBlock}`,
        confidence: "medium",
        evidence: {
          signal: "S3",
          text: `${wallets.length} holder wallets bought in the launch block ${firstBlock}${LAUNCH_BLOCK_SPAN ? " or the next one" : ""}.`,
          txs: [...new Set(inBundle.map((t) => t.tx))].slice(0, MAX_EVIDENCE_TXS),
          accounts: [],
        },
      });
    }
  }

  // ---- S4: repeated same-block, same-direction trades ----
  const slots = new Map<string, Set<string>>();
  for (const t of facts.walletTrades) {
    if (!persons.has(t.wallet)) continue;
    const k = `${t.block}:${t.kind}`;
    const s = slots.get(k) || new Set<string>();
    s.add(t.wallet);
    slots.set(k, s);
  }
  const pairCount = new Map<string, number>();
  for (const s of slots.values()) {
    if (s.size < 2 || s.size > 12) continue; // a block with many holders trading is market noise
    const arr = [...s].sort();
    for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++) {
      const k = arr[i] + "|" + arr[j];
      pairCount.set(k, (pairCount.get(k) || 0) + 1);
    }
  }
  for (const [k, c] of pairCount) {
    if (c < S4_MIN_COINCIDENCES) continue;
    const [a, b] = k.split("|");
    groups.push({
      id: id("S4"),
      signal: "S4",
      members: [a, b],
      via: null,
      confidence: "weak",
      evidence: {
        signal: "S4",
        text: `${short(a)} and ${short(b)} traded ${facts.symbol} in the same block and direction ${c} times.`,
        txs: [],
        accounts: [a, b],
      },
    });
  }

  // drop groups that reference addresses we do not hold (defensive)
  return groups.filter((g) => g.members.every((m) => byAddr.has(m)));
}

function fmtAmt(x: number): string {
  if (x >= 1e9) return (x / 1e9).toFixed(2) + "B";
  if (x >= 1e6) return (x / 1e6).toFixed(2) + "M";
  if (x >= 1e3) return (x / 1e3).toFixed(1) + "K";
  return x.toFixed(2);
}
