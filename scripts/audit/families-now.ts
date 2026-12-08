import "../env";
import { computeStudy } from "../../src/lib/analysis";
const s = computeStudy();
console.log(s.families.count, s.families.multiTokenFamilies, s.families.tokensInMultiTokenFamilies, s.families.sizes.filter((x) => x > 1).join(","));
