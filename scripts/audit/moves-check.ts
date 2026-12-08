import "../env";
import { entityMoves } from "../../src/lib/moves";
for (const m of entityMoves(0.1).slice(0, 12)) console.log(m.symbol, m.mint, m.entityId, m.wallets, m.pctBefore.toFixed(2), (m.change * 100).toFixed(1) + "%", m.day);
