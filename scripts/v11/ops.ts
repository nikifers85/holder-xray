import "../env";
import { operators } from "../../src/lib/operators";
for (const o of operators()) console.log(o.tokens.length, o.wallets, o.tokens.map((t) => t.symbol).join(","), "| shared:", o.shared.slice(0, 4).map((s) => `${s.address.slice(0, 8)}(${s.roles.join("/")} x${s.tokens.length})`).join(" "));
