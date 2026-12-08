import "../env";
import { computeExploratory } from "../../src/lib/analysis";
// Shape check only (group sizes); prints no outcome.
const e = computeExploratory();
console.log({ n: e.n, ready: e.ready, e1: e.e1.deciles.map((d) => d.n), e2: [e.e2.flagged, e.e2.notFlagged], e3: e.e3.terciles.map((t) => `${t.n}@${t.stat?.toFixed(2)}`), e4: [e.e4.synthetic, e.e4.notSynthetic] });
