import "../env";
import fs from "node:fs";
import { rpc } from "../../src/lib/solana";
// First-activity time of busy registry candidates (oldest signature; one getTransactionsForAddress
// "signatures" call each). A property of the address, not of any token or price.
(async () => {
  const [inp, outp] = process.argv.slice(2);
  const cand = JSON.parse(fs.readFileSync(inp, "utf8")) as { address: string; exchange: string | null; profile: { kind: string; sigs: number; firstTs: number | null } | null }[];
  const prev: Record<string, number | null> = fs.existsSync(outp) ? JSON.parse(fs.readFileSync(outp, "utf8")) : {};
  const todo = cand.filter((c) => !c.exchange && !(c.address in prev) && (!c.profile || c.profile.sigs >= 1000 || c.profile.firstTs === null));
  let i = 0;
  for (const c of todo) {
    try {
      const r = await rpc<{ data: { blockTime: number | null }[] }>("getTransactionsForAddress", [c.address, { transactionDetails: "signatures", sortOrder: "asc", limit: 1 }]);
      prev[c.address] = r.data[0]?.blockTime ?? null;
    } catch (e) { prev[c.address] = null; console.log("err", c.address.slice(0, 6), (e as Error).message.slice(0, 80)); }
    if (++i % 25 === 0) { fs.writeFileSync(outp, JSON.stringify(prev)); console.log(i, "/", todo.length); }
  }
  for (const c of cand) if (c.profile?.firstTs && !(c.address in prev)) prev[c.address] = c.profile.firstTs;
  fs.writeFileSync(outp, JSON.stringify(prev));
  console.log("done", todo.length, "looked up; total with age", Object.values(prev).filter((x) => x).length);
})();
