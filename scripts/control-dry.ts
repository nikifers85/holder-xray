import "./env";
import { controlGroup } from "../src/lib/study";
// Dry run of the control-group selection (no snapshot, nothing frozen).
controlGroup(() => {}).then((c) => { console.log(c.length, c.map((x) => x.symbol).join(",")); process.exit(0); });
