import "../env";
import { deepTargets } from "../../src/lib/deep";
const t = deepTargets(100); console.log(t.length, t.slice(0, 5).map((m) => m.slice(0, 8)).join(" "));
