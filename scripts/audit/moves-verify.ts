import "../env";
import { getDb } from "../../src/lib/db";
import { entityMoves } from "../../src/lib/moves";
import { ownerBalance, rpc } from "../../src/lib/solana";
// Re-reads on chain the members of entities shown at -100 %: stored daily value vs balance now, and
// whether the owner still has any token account for the mint.
(async () => {
const out: string[] = [];
for (const m of entityMoves(0.99).slice(0, 12)) {
  const snap = JSON.parse((getDb().prepare("SELECT json FROM snapshots WHERE mint = ? ORDER BY day DESC LIMIT 1").get(`${m.mint}:entities`) as { json: string }).json);
  const ent = snap.entities.find((e: { id: string }) => e.id === m.entityId);
  for (const a of ent.members.slice(0, 3)) {
    const now = await ownerBalance(a, m.mint).catch((e) => `ERR ${(e as Error).message.slice(0, 60)}`);
    const accs = await rpc<{ value: unknown[] }>("getTokenAccountsByOwner", [a, { mint: m.mint }, { encoding: "jsonParsed" }]).then((r) => r.value.length).catch(() => "ERR");
    out.push(`${m.symbol} ${m.mint.slice(0, 6)} ${m.entityId} ${a.slice(0, 6)} stored=${snap.balances[a]} now=${now} tokenAccounts=${accs}`);
  }
}
console.log(out.join("\n"));
})();
