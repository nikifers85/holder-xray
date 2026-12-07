import "./env";
import { EXCHANGES, PROGRAMS } from "../src/lib/services";
import { accountOwners, rpc } from "../src/lib/solana";

// Checks the seed list on chain: exchanges must behave like hubs, program ids must be executable.
async function main() {
  const progs = await accountOwners(Object.keys(PROGRAMS));
  for (const [id, name] of Object.entries(PROGRAMS)) {
    const a = progs.get(id);
    console.log(`program ${a?.executable ? "OK " : "BAD"} ${name} ${id}`);
  }
  for (const [addr, name] of Object.entries(EXCHANGES)) {
    const sigs = await rpc<{ blockTime: number | null }[]>("getSignaturesForAddress", [addr, { limit: 1000 }]);
    const span = sigs.length > 1 ? (sigs[0].blockTime! - sigs[sigs.length - 1].blockTime!) / 3600 : null;
    console.log(`exchange ${sigs.length >= 1000 && span !== null && span < 72 ? "HUB" : "low"} ${name} ${addr} sigs=${sigs.length} span_h=${span?.toFixed(1)}`);
  }
}
main();
