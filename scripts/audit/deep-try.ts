import "../env";
import { deepEligibility, runDeep } from "../../src/lib/deep";
const mint = process.argv[2];
console.log(deepEligibility(mint));
const t = Date.now();
runDeep(mint, Number(process.argv[3] || 20)).then((r) => { console.log(JSON.stringify({ ...r, roots: r.roots.length }, null, 1)); console.log("s", Math.round((Date.now() - t) / 1000)); });
