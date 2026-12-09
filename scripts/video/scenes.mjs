// Scene list of the demo video. Each scene has:
//   seconds  target length (the recorder pads or, if a page is slow, runs a little long)
//   subs(f)  [offsetSec, durationSec, text][] — text built ONLY from facts `f` (see facts.mjs)
//   steps    [offsetSec, async ({ page, h, f }) => …][] — read-only browser actions
// Never click Rescan / Run Deep X-ray / Connect: the recorder only navigates, scrolls, types in the
// search box and presses "Try an example wallet".
import { fmt, HERO_MINT, LIVE_MINT } from "./facts.mjs";

const { int, usdShort, pv, dayMonth } = fmt;
const pct1 = (x) => `${x.toFixed(1)}%`;
const hhmm = (ms) => new Date(ms).toISOString().slice(11, 16);
const checkerSays = (cg) => (cg === null ? "no top-10 figure" : cg < 20 ? "well distributed" : cg < 50 ? "moderately concentrated" : "concentrated");

function fundingLine(t) {
  const e = t.e1;
  if (!e || !t.funding) return `X-Ray found no linked wallets among the top ${t.personWallets}.`;
  const { spreadSec, roots, viaRelays, withTs } = t.funding;
  const how = roots === 1 ? (viaRelays === e.wallets ? "through relays of one wallet" : "by one wallet") : `by ${roots} funders`;
  const when = withTs === e.wallets && spreadSec !== null ? ` within ${int(spreadSec)} seconds` : "";
  return `X-Ray: ${e.wallets} of ${t.personWallets} top wallets got their first SOL${when}, ${how}.`;
}
function buysLine(t) {
  const a = t.arrivals;
  if (!t.e1 || !a) return null;
  if (a.noDexBuys === a.wallets && t.dexBuyers === 0)
    return `None of them bought on a DEX${a.byTransfer ? `: ${a.byTransfer === a.wallets ? "all" : a.byTransfer} received the token by transfer` : ""}.`;
  return `${a.noDexBuys} of ${a.wallets} have no DEX buy on record.`;
}
function laterLines(t) {
  const s = t.since;
  if (!s) return ["Since this scan: no later snapshot yet."];
  const hours = Math.round((s.nowAt - s.scanAt) / 3_600_000);
  const when = hours < 48 ? `${hours} hours later` : `${Math.round(hours / 24)} days later`;
  const out = [`${when} (${dayMonth(s.nowAt)}): FDV ${usdShort(s.fdvNow)}, ${int(s.holdersNow)} holders. At the scan: ${usdShort(s.fdvScan)}, ${int(s.holdersScan)}.`];
  if (s.e1 && s.exitSoldPct !== null) out.push(`Entity ${s.e1.id}'s wallets: ${s.exitSoldPct}% of the tokens that left them were sold on a DEX.`);
  else if (s.e1 && s.e1.changePct !== null) out.push(`Entity ${s.e1.id}'s balance since the scan: ${s.e1.changePct >= 0 ? "+" : ""}${Math.round(s.e1.changePct)}%.`);
  return out;
}
function studyResultLine(f) {
  const st = f.study;
  if (!st.horizons[7]) return `Pre-registered H1–H3 are tested at 7 days. 7-day results: published ${st.due7}.`;
  const t = st.tests;
  return `7-day results (registered engine v1, Holm p): H1 ${pv(t.h1Spearman.pHolm)} and ${pv(t.h1Fisher.pHolm)} · H2 ${pv(t.h2MannWhitney.pHolm)} · H3 ${pv(st.h3.fisher.pHolm)} and ${pv(st.h3.mannWhitney.pHolm)}.`;
}
function exploratoryLine(f) {
  const r = f.report?.e1;
  if (!r || !r.rows.length) return "Exploratory block: deaths by decile of naive top-10 (see /report).";
  const cols = ["d7", "d5", "d3", "d1"];
  const col = cols.find((c) => r.rows.some((x) => x[c] && x[c] !== "—"));
  if (!col) return "Exploratory block: deaths by decile of naive top-10, filled in as outcomes arrive.";
  const first = r.rows[0], last = r.rows.at(-1);
  const days = col.slice(1);
  const tail = days === "7" ? "" : ` 7-day: ${f.study.due7}.`;
  return `Deaths at ${days} day${days === "1" ? "" : "s"}: ${last.label} (most concentrated) ${last[col]}, ${first.label} (least) ${first[col]}.${tail}`;
}

export const scenes = [
  {
    id: "hook",
    seconds: 15,
    subs: (f) => [
      [0.4, 7, `${int(f.hero.holders)} holders, top-10 ${pct1(f.hero.cgTop10)}, ${usdShort(f.hero.fdv)} FDV.`],
      [7.6, 7, `Every holder checker says: ${checkerSays(f.hero.cgTop10)}.`],
    ],
    steps: [
      [0, async ({ h }) => { await h.goto(`/t/${HERO_MINT}`, "What a checker sees"); }],
      [6, async ({ h }) => { await h.scrollToText("What a checker sees", 110); }],
    ],
  },
  {
    id: "xray",
    seconds: 25,
    subs: (f) => [
      [0.3, 8, fundingLine(f.hero)],
      [8.5, 7, buysLine(f.hero) ?? "Every link shows its evidence."],
      [15.7, 9, `The top ${f.hero.personWallets} wallets are at most ${f.hero.independentAtMost} independent ${f.hero.independentAtMost === 1 ? "holder" : "holders"}. Linked means probable common control, not identity.`],
    ],
    steps: [
      [0, async ({ h }) => { await h.scrollToSel("#entities", 70, 1800); }],
      [9, async ({ h }) => { await h.scrollToText("Evidence", 160, 1600); }],
      [17, async ({ h }) => { await h.scrollBy(260, 1500); }],
    ],
  },
  {
    id: "after",
    seconds: 15,
    subs: (f) => {
      const [a, b] = laterLines(f.hero);
      return b ? [[0.4, 7.4, a], [8, 6.8, b]] : [[0.4, 14, a]];
    },
    steps: [[0, async ({ h }) => { await h.scrollToText("Since this scan", 90, 1600); }]],
  },
  {
    id: "study",
    seconds: 38,
    subs: (f) => {
      const st = f.study;
      const syn = f.report?.synthetic;
      return [
        [0.3, 7.5, `The study: ${int(st.cohort)} launchpad tokens + ${st.control} control, pre-registered, cohort frozen ${dayMonth(st.t0)} ${hhmm(st.t0)} UTC.`],
        [8, 7.5, syn ? `Engine v1.2: in ${syn.n} of ${syn.of} tokens, one entity holds 20+ of the 40 largest holder wallets (synthetic base).` : `Registered engine v1: ${st.syntheticV1} of ${st.scanned} synthetic holder bases.`],
        [16, 8, studyResultLine(f)],
        [24.5, 6, "Exploratory block, written after the 1-day table: deaths by decile of naive top-10."],
        [30.7, 7, exploratoryLine(f)],
      ];
    },
    steps: [
      [0, async ({ h }) => { await h.goto("/report", "Who really owns"); await h.scrapeReport(); }],
      [15.5, async ({ h }) => { await h.scrollToText("Final table: pre-registered hypotheses", 90, 1800); }],
      [24, async ({ h }) => { await h.scrollToText("Exploratory analyses", 90, 1800); }],
      [30, async ({ h }) => { await h.scrollToText("E1 · Deaths by decile", 120, 1400); }],
    ],
  },
  {
    id: "walkthrough",
    seconds: 32,
    subs: (f) => {
      const t = f.live;
      if (!t) return [[0.3, 29, "Walkthrough: paste any Solana mint into the search box."]];
      const xr = t.e1 ? `X-Ray: ${t.largestEntityWallets} of ${t.personWallets} top wallets in one entity.` : `X-Ray: no linked wallets among the top ${t.personWallets}.`;
      const s = t.since;
      const sinceLine = s
        ? `Since this scan: ${int(s.holdersScan)} → ${int(s.holdersNow)} holders${s.e1 && s.e1.changePct !== null ? `; entity ${s.e1.id} balance ${s.e1.changePct === 0 ? "unchanged" : `${s.e1.changePct > 0 ? "+" : ""}${Math.round(s.e1.changePct)}%`}` : ""}.`
        : "Since this scan: no later snapshot yet.";
      return [
        [0.3, 5.5, "Try it on a live token: paste a mint into the search box."],
        [6, 6.5, `${t.symbol}: a checker sees top-10 ${pct1(t.cgTop10)} across ${int(t.holders)} holders. ${xr}`],
        [12.7, 4.3, "Every link comes with its evidence and Solscan transactions."],
        [17.2, 3.8, sinceLine + (t.operator ? ` Same probable operator in ${t.operator.otherTokens} other tokens.` : "")],
        [21.2, 10.5, "/bags: any Solana wallet, ranked by real ownership. Read-only, or try an example wallet."],
      ];
    },
    steps: [
      [0, async ({ h }) => { await h.goto("/", "Wallets aren"); }],
      [1.5, async ({ h, f }) => { if (f.live) await h.searchMint(LIVE_MINT); }],
      [12.5, async ({ h, f }) => { if (f.live) await h.scrollToText("Evidence", 160, 1800); }],
      [17, async ({ h, f }) => {
        if (!f.live) return;
        if (f.live.operator) await h.scrollToText("Same probable operator", 200, 1200);
        else if (f.live.since) await h.scrollToText("Since this scan", 90, 1200);
      }],
      [21, async ({ h }) => { await h.goto("/bags", "Try an example wallet"); await h.clickExampleWallet(); }],
    ],
  },
  {
    id: "sources",
    seconds: 20,
    subs: () => [
      [0.3, 10, "CoinGecko API: top holders with PnL, wallet transfers, trades and balances, megafilter, OHLCV and holders chart."],
      [10.5, 9.3, "Solana RPC: first-funder tracing through relay wallets, and getProgramAccounts to read holders straight from the chain."],
    ],
    steps: [[0, async ({ h }) => { await h.card("sources"); }]],
  },
  {
    id: "rigor",
    seconds: 19,
    subs: (f) => {
      const a = f.audit;
      return [
        [0.3, 5.2, `Audited precision: S1 relays ${a.s1Relays.frac}, S1 direct new wallets ${a.s1Direct.frac}, two-signal links ${a.twoSignal}.`],
        [5.6, 4.4, `S2 ${a.s2Direct.frac} and ${a.s2Common.frac}, S3 ${a.s3.frac}: weak links, shown but never merged.`],
        [10.1, 4, "Engines: v1 registered for the study, v1.1 and v1.2 as robustness. We only see the top holders."],
        [14.4, 4.4, "Wallets aren't people."],
      ];
    },
    steps: [
      [0, async ({ h }) => { await h.card("rigor"); }],
      [14.2, async ({ h }) => { await h.card("close"); }],
    ],
  },
];
