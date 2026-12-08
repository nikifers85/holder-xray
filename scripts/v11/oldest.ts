import "../env";
import { rpc } from "../../src/lib/solana";
(async () => {
  for (const a of process.argv.slice(2)) {
    const r = await rpc<{ data: { signature: string; blockTime: number; err: unknown }[] }>("getTransactionsForAddress", [a, { transactionDetails: "signatures", sortOrder: "asc", limit: 4 }]);
    console.log(a.slice(0, 8), r.data.map((x) => `${x.signature.slice(0, 10)} ${new Date(x.blockTime * 1000).toISOString()}${x.err ? " ERR" : ""}`));
  }
})();
