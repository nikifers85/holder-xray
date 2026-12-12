// Display-only links (Addendum 12-dic §1.4). Engine v1.1/v1.2 treats a wallet in the service registry as a service:
// it never joins wallets, at any hop, and its own holder wallet is non-person. When such a wallet is itself one of the
// token's largest holders and paid another top holder's first SOL, that fact is still worth seeing. These links are
// drawn as weak, with their evidence, and never merged: they are not passed to the engine, so no entity, metric or
// study figure changes. Exchanges are left out (an exchange paying a withdrawal is not evidence of common control).
import type { Holder, LinkGroup } from "./engine/types";
import { registry } from "./engine/v11";

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
const isoMin = (ts: number) => new Date(ts * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC";

export function registryFunderLinks(holders: Holder[]): LinkGroup[] {
  const services = registry().services;
  const inTop = new Map(holders.map((h) => [h.address, h]));
  const byFunder = new Map<string, Holder[]>();
  for (const h of holders) {
    if (h.kind !== "person" || !h.funding || h.fundingStatus !== "found") continue;
    // The first registry wallet on the funding path that is also a top holder (scan-time person).
    const a = h.funding.hops.find((x) => x !== h.address && services.has(x) && services.get(x)!.category !== "exchange" && inTop.get(x)?.kind === "person");
    if (!a) continue;
    byFunder.set(a, [...(byFunder.get(a) || []), h]);
  }
  const out: LinkGroup[] = [];
  let n = 0;
  for (const [a, fundees] of byFunder) {
    const svc = services.get(a)!;
    const rank = inTop.get(a)!.rank;
    const ts = fundees.map((h) => h.funding!.ts).filter((t): t is number => t !== null).sort((x, y) => x - y);
    const when = ts.length ? (ts.length === 1 ? ` on ${isoMin(ts[0])}` : ` between ${isoMin(ts[0])} and ${isoMin(ts[ts.length - 1])}`) : "";
    const who = fundees.map((h) => `#${h.rank} ${short(h.address)}`).join(", ");
    out.push({
      id: `R${++n}`,
      signal: "S1",
      members: [a, ...fundees.map((h) => h.address)],
      via: a,
      confidence: "weak",
      evidence: {
        signal: "S1",
        text:
          `Holder #${rank} ${short(a)} paid the first SOL of ${who}${when}${fundees.some((h) => h.funding!.hops.length > 1) ? " (through relay wallets)" : ""}. ` +
          `${short(a)} is in the service registry as "${svc.label}", and a listed service never merges wallets (engine v1.1 and v1.2): ` +
          `this link is drawn but not merged, and it changes no figure on this page.`,
        txs: fundees.map((h) => h.funding!.signature).filter(Boolean),
        accounts: [a, ...new Set(fundees.flatMap((h) => h.funding!.hops))],
      },
    });
  }
  return out;
}
