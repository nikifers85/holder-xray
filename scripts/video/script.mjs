// THE SCRIPT of the demo video: 8 scenes, each with
//   narration(f)  → [{ id, text }]  one sentence per segment; text is built ONLY from the facts `f`
//                   (facts.mjs). A clause whose figure is unknown is dropped, never guessed.
//   visuals(f)    → [{ at, type, ... }]  what is on screen; `at` = index of the narration segment the
//                   visual starts with (0 = scene start). Types are drawn by stage.html.
//   note          → keep "probable common control, not identity" on screen for the whole scene.
// Segment ids (e.g. "s2-b") are also the file names for human voice overrides in video/voice/.
// On 14 Dec, when /api/study/results marks the 7-day horizon ready, scene 5 switches by itself to the
// 7-day figures and the five registered tests with their Holm-adjusted p.

// ---------- formatting ----------
const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
export const word = (n) => (Number.isInteger(n) && n >= 0 && n < WORDS.length ? WORDS[n] : int(n));
export const int = (n) => Math.round(n).toLocaleString("en-US");
const pct1 = (x) => `${x.toFixed(1)}%`; // subtitles use symbols; speak.mjs says "percent"
const PROD_HOST = "holder-xray.up.railway.app"; // the close card and the teaser always show production (11-dic (b) §A.5)
const pctShort1 = (x) => `${x.toFixed(1)}%`;
const pc0 = (x) => `${Math.round(x * 100)}`;
/** Money in subtitles: "$283 million", "$1.2 billion", "$1,532" (speak.mjs says "dollars"). */
export function usdWords(n) {
  if (n === null || n === undefined) return null;
  if (n >= 1e9) return `$${+(n / 1e9).toFixed(1)} billion`;
  if (n >= 1e6) return `$${Math.round(n / 1e6)} million`;
  return `$${int(n)}`;
}
export function usdShort(n) {
  if (n === null || n === undefined) return "n/a";
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${Math.round(n / 1e6)}M`;
  return `$${int(n)}`;
}
const ORD = (d) => (d % 10 === 1 && d !== 11 ? "st" : d % 10 === 2 && d !== 12 ? "nd" : d % 10 === 3 && d !== 13 ? "rd" : "th");
export const monthDay = (ms) => { const d = new Date(ms); return `${d.toLocaleString("en-US", { month: "long", timeZone: "UTC" })} ${d.getUTCDate()}${ORD(d.getUTCDate())}`; };
export const shortDate = (ms) => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const pvalShort = (p) => (p === null || p === undefined ? "n/a" : p < 0.001 ? "< 0.001" : p.toFixed(3));
const checkerSays = (cg) => (cg === null || cg === undefined ? null : cg < 20 ? "well distributed" : cg < 50 ? "moderately concentrated" : "concentrated");
const horizonLabel = (h) => `${h}-day`;
const join = (...parts) => parts.filter(Boolean).join(" ");
const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
const pctOf = (k, n) => Math.round((100 * k) / n);
/** $141.6 million / $2.51 million: one decimal from $10M, two below (as on the home page). */
export const usdMillions = (n) => (n >= 1e6 ? `$${(n / 1e6).toFixed(n >= 1e7 ? 1 : 2)} million` : `$${int(n)}`);
const usdM = (n) => (n >= 1e6 ? `$${(n / 1e6).toFixed(n >= 1e7 ? 1 : 2)}M` : `$${int(n)}`);
/** UBF's fixed after-figures: the daily snapshot of HERO_ANCHOR_DAY (Addendum 11-dic §1.1). */
const anchorOf = (f) => (f.hero.anchor?.fdv !== null && f.hero.anchor?.fdv !== undefined ? f.hero.anchor : null);
const anchorHours = (f) => Math.round((f.hero.anchor.at - f.hero.scannedAt) / 3_600_000);
/** The five registered tests (H1a, H1b, H2, H3a, H3b): from `registered` once final, else from the test fields. */
const nTests = (st) => st.registered?.length ?? [st.tests?.h1Spearman, st.tests?.h1Fisher, st.tests?.h2MannWhitney, st.h3?.fisher, st.h3?.mannWhitney].filter(Boolean).length;
const TEST_IDS = ["H1a", "H1b", "H2", "H3a", "H3b"];

// ---------- study wording ----------
// No per-hypothesis verdicts: the video reports each registered test with its Holm-adjusted p (field
// `registered` of /api/study/results) and the API's own summary sentence. Rank quintiles are not used
// (they split a tie); H1 is shown with the tie-respecting groups. Figures are said as they come out.
function deathPhrase(k, n) { return `${int(k)} of ${int(n)}`; }
const rate = (x) => x.k / x.n;
/** H3, registered engine v1: synthetic holder base vs the rest, at the latest ready horizon. */
function h3Split(f) {
  const sp = f.study.syntheticSplit ?? [];
  const a = sp.find((x) => x.synthetic === true), b = sp.find((x) => x.synthetic === false);
  return a?.n && b?.n ? { syn: { k: a.deaths, n: a.n, ret: a.medianReturn ?? null }, rest: { k: b.deaths, n: b.n, ret: b.medianReturn ?? null } } : null;
}
/** A median return in words for the narration: "35%", "99.6%"; "more than 99.9%" where one decimal would still say 100%
 *  (Addendum 14-dic §1.2: −99.97% must not sound like "down 100%"). */
export function retWords(x) {
  const v = Math.abs(100 * x), r = Math.round(v);
  if (!(r >= 100 && v < 100)) return `${r}%`;
  const one = v.toFixed(1);
  return one === "100.0" ? "more than 99.9%" : `${one}%`;
}
/** The same median on screen: as many decimals as it takes not to show 100 ("99.97%"). */
export function retFigure(x) {
  const v = Math.abs(100 * x), r = Math.round(v);
  if (!(r >= 100 && v < 100)) return `${r}%`;
  for (let d = 1; d <= 6; d++) { const t = v.toFixed(d); if (!t.startsWith("100")) return `${t}%`; }
  return `${v}%`;
}
/** Scene 5 (12-dic (d) §2): the median return of the two H3 groups, full video only. */
export function medianSentence(h3) {
  if (!h3 || h3.syn.ret === null || h3.rest.ret === null) return null;
  const dir = (x) => (x < 0 ? "down" : "up");
  const rest = dir(h3.rest.ret) === dir(h3.syn.ret) ? retWords(h3.rest.ret) : `${dir(h3.rest.ret)} ${retWords(h3.rest.ret)}`;
  return `The median flagged token was ${dir(h3.syn.ret)} ${retWords(h3.syn.ret)}; the median of the rest, ${rest}.`;
}
/** Sentences the full video says and the cut for X leaves out (12-dic (d) §1–2). */
export const NOT_IN_X_CUT = ["s5-m", "s5-f"];

// ---------- scene 5 verdict wording (Addendum 13-dic §1): every variant comes from the data ----------
/** Full video, after the median sentence: both H3 tests (H3a deaths, H3b returns), after Holm. */
export function h3BothText(deaths, returns) {
  if (deaths && returns) return "Both are registered tests, and both hold.";
  if (deaths) return "Both are registered tests: the one on deaths holds, the one on returns does not.";
  if (returns) return "Both are registered tests: the one on returns holds, the one on deaths does not.";
  return "Both are registered tests, and neither holds.";
}
/** Cut for X, which says only the deaths sentence: H3a alone. */
export function h3DeathsText(deaths) {
  return deaths ? "That is a registered test, and it holds." : "That is a registered test, and it does not hold.";
}
/**
 * H1 (more hidden concentration → worse). The tests are one-sided, so "held" is H1a or H1b significant after Holm.
 * Otherwise the sign comes from the death rates of the tie-respecting groups (lowest vs highest hidden concentration):
 * "contrary" (the lowest group died more), "expected" (the highest died more, not significant), "none" (equal / unknown).
 */
export const H1_KINDS = ["held", "contrary", "expected", "none"];
export function h1Text(kind) {
  return {
    held: "My first hypothesis held: tokens with more hidden concentration did worse.",
    contrary: "My first hypothesis failed: tokens with more hidden concentration did not die more. They died less.",
    expected: "My first hypothesis failed: tokens with more hidden concentration died more, but the test does not hold.",
    none: "My first hypothesis was not confirmed.",
  }[kind];
}
/** Closing count: K of the n registered tests significant after Holm ("None", "One", "All five", "Two of the five"). */
export function countText(K, n) {
  const head = K === 0 ? `None of the ${word(n)}` : K === n ? `All ${word(n)}` : `${cap(word(K))} of the ${word(n)}`;
  return `${head} registered tests reached significance. Every result is on the site.`;
}
/** Sentences said only in the cut for X, each in place of a sentence of the full video. */
export function xOnly(f) {
  const { st, sig } = s5Parts(f);
  if (!st.final || !h3Split(f)) return [];
  return [{ id: "s5-dx", replaces: "s5-d", text: h3DeathsText(sig("H3a")) }];
}
/** E4 (exploratory, engine v1.2): the same split, only if the API labels say which group is which. */
function e4Split(f, h) {
  const g = f.study.e4;
  if (!g || !h) return null;
  const isSyn = (x) => /synthetic/i.test(x.label ?? "") && !/\b(not|non|no|without|rest|other)\b/i.test(x.label ?? "");
  const syn = g.filter(isSyn), rest = g.filter((x) => !isSyn(x));
  if (syn.length !== 1 || rest.length !== 1) return null;
  const a = syn[0].d[h], b = rest[0].d[h];
  return a && b ? { syn: a, rest: b, labels: [syn[0].label, rest[0].label] } : null;
}
/** H1 groups (ties never split): lowest vs highest group with known deaths. */
function h1Ends(f) {
  const g = (f.study.groups ?? []).filter((x) => x.k !== null && x.kn);
  return g.length >= 2 ? { low: g[0], high: g.at(-1), n: g.length } : null;
}
/** E1 (exploratory): deaths by decile of naive top-10, least vs most concentrated group at horizon h. */
function e1Ends(f, h) {
  const g = (f.study.e1 ?? []).filter((x) => x.d[h]);
  return g.length >= 2 ? { low: g[0].d[h], high: g.at(-1).d[h], n: g.length } : null;
}
const studyH = (f) => (f.study.final ? 7 : f.study.latestH);
const dataLabel = (f) => (f.study.final ? "Seven-day data" : `${horizonLabel(f.study.latestH)} data, preliminary`);

// ---------- narration ----------
function s1(f) {
  const h = f.hero;
  const cs = checkerSays(h.cgTop10);
  const parts = [
    h.holders !== null && `${int(h.holders)} holders`,
    h.cgTop10 !== null && `a top ten holding ${pct1(h.cgTop10)}`,
    h.fdv && `a valuation of ${usdWords(h.fdv)}`,
  ].filter(Boolean);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")}, and ${parts.at(-1)}` : parts[0];
  return [
    { id: "s1-a", text: `On ${monthDay(h.scannedAt)}, a Solana token had ${list}.` },
    cs && { id: "s1-b", text: `Every holder checker called it ${cs}.` },
  ].filter(Boolean);
}
function s2(f) {
  const h = f.hero, e = h.e1, fu = h.funding, a = h.arrivals;
  const out = [{ id: "s2-a", text: "Holder X-Ray looked at who funded those wallets." }];
  if (e && fu) {
    const who = e.wallets === h.personWallets ? `The ${e.wallets} largest holders all` : `${e.wallets} of the ${h.personWallets} largest holders`;
    const when = fu.withTs === e.wallets && fu.spreadSec !== null ? ` within ${int(fu.spreadSec)} seconds` : "";
    const relay = fu.viaRelays === e.wallets && fu.distinctRelays === e.wallets ? ", each through its own relay" : fu.viaRelays === e.wallets ? ", through relay wallets" : "";
    const from = fu.roots === 1 ? ", from one wallet" : ` from ${word(fu.roots)} wallets`;
    out.push({ id: "s2-b", text: `${who} got their first SOL${when}${relay}${from}.` });
  }
  if (e && a && a.noDexBuys === a.wallets) {
    const tail = a.byTransfer === a.wallets ? ": each received its tokens by transfer" : a.byTransfer > 0 ? `: ${int(a.byTransfer)} received their tokens by transfer` : "";
    out.push({ id: "s2-c", text: `CoinGecko shows no DEX buy for any of them${tail}.` });
  }
  return out;
}
function s3(f) {
  const a = anchorOf(f);
  const out = [];
  if (a) {
    const hours = anchorHours(f);
    const when = hours < 72 ? `${hours} hours later` : `${Math.round(hours / 24)} days later`;
    out.push({ id: "s3-a", text: `${when}, the valuation was ${usdWords(a.fdv)}.` });
  }
  out.push({ id: "s3-b", text: "Wallets aren't people." });
  return out;
}
function s4(f) {
  const t = f.live, d = f.liveDeep;
  const out = [
    { id: "s4-a", text: "Paste any Solana token." },
    { id: "s4-b", text: "X-Ray pulls the top holders and their trades from the CoinGecko API, then traces each wallet's first funding on Solana." },
    { id: "s4-c", text: "Wallets that share a funder become one entity, and every link shows its evidence." },
  ];
  if (!t) return out;
  if (t.past) {
    // No token meets the "Still live" rule now: the last one the row showed, in the past tense (11-dic (c) §1.5).
    if (t.cgTop10 !== null) out.push({ id: "s4-d", text: `On ${monthDay(t.scannedAt)}, a checker saw ${pct1(t.cgTop10)} in the top ten.` });
    if (t.e1) {
      const est = d && d.lo !== null && d.lo !== undefined ? `, and estimated that ${pc0(d.lo) === pc0(d.hi) ? `${pc0(d.lo)}%` : `${pc0(d.lo)}–${pc0(d.hi)}%`} of the smaller holders shared a funder too` : "";
      out.push({ id: "s4-e", text: `X-Ray saw ${t.largestEntityWallets} of ${t.personWallets} top wallets in one entity${est}.` });
    }
    return out;
  }
  const alive = f.study.latestH !== null; // picked among tokens not dead at the latest horizon
  if (t.cgTop10 !== null) out.push({ id: "s4-d", text: `${alive ? "This token is still trading: a" : "A"} checker sees ${pct1(t.cgTop10)} in the top ten.` });
  if (t.e1) {
    const est = d && !d.collapsed ? `, and estimates that ${pc0(d.lo) === pc0(d.hi) ? `${pc0(d.lo)}%` : `${pc0(d.lo)}–${pc0(d.hi)}%`} of the smaller holders share a funder too` : "";
    out.push({ id: "s4-e", text: `X-Ray sees ${t.largestEntityWallets} of ${t.personWallets} top wallets in one entity${est}.`, pron: { estimates: "ˈɛstᵻmˌeɪts" } });
  }
  return out;
}
/** Scene 3b (Addendum 11-dic §1.2): the second case, a token this site's home page showed as still live. */
function s3b(f) {
  const c = f.case2;
  if (!c?.drop || !c.fdvShown) return [];
  return [
    { id: "s3b-a", text: "It happened again." },
    { id: "s3b-b", text: `On ${monthDay(c.shownAt)}, this site's home page showed a second token as still live, at ${usdMillions(c.fdvShown)}.`, pron: { live: "lˈaɪv" } },
    // Same form as scene 3 (12-dic (b) §3.2): hours from the home page showing it to the anchor snapshot.
    { id: "s3b-c", text: `${c.drop.hours < 72 ? `${c.drop.hours} hours later` : `${Math.round(c.drop.hours / 24)} days later`}, the valuation was ${usdWords(c.drop.fdv)}.` },
  ];
}
/** Deaths rate of a {k, n} split. */
const rateOf = (x) => (x?.n ? x.k / x.n : null);
/** Scene 5 sentences, fixed wording (Addendum 11-dic §1.3); the variant is chosen by the data. */
function s5Parts(f) {
  const st = f.study, h = studyH(f), h3 = h ? h3Split(f) : null;
  const reg = st.final ? st.registered ?? [] : [];
  const sig = (id) => reg.find((t) => t.id === id)?.significant === true;
  const g = h1Ends(f), e1 = h ? e1Ends(f, h) : null;
  const h1Sig = sig("H1a") || sig("H1b");
  const h1Inverted = !!g && rateOf({ k: g.low.k, n: g.low.kn }) > rateOf({ k: g.high.k, n: g.high.kn });
  const h1Expected = !!g && rateOf({ k: g.high.k, n: g.high.kn }) > rateOf({ k: g.low.k, n: g.low.kn });
  const h1Kind = h1Sig ? "held" : h1Inverted ? "contrary" : h1Expected ? "expected" : "none";
  const fSaid = !!e1 && rateOf(e1.low) > rateOf(e1.high);
  return { st, h, h3, reg, sig, h1Kind, fSaid, K: reg.filter((t) => t.significant === true).length };
}
function s5(f) {
  const { st, h, h3, sig, h1Kind, fSaid, K } = s5Parts(f);
  const out = [
    { id: "s5-a", text: `Is this rare? On ${monthDay(st.t0)} I froze ${int(st.cohort)} new launchpad tokens and pre-registered ${word(nTests(st))} tests before any outcome existed.` },
    { id: "s5-b", text: `The registered engine flagged ${int(st.syntheticV1)} of them: one entity holding 20 or more of the 40 largest wallets.` },
  ];
  if (h3) out.push({ id: "s5-c", text: `${cap(word(h))} days later, ${pctOf(h3.syn.k, h3.syn.n)}% of the flagged tokens were dead, against ${pctOf(h3.rest.k, h3.rest.n)}% of the rest.` });
  const med = medianSentence(h3);
  if (med) out.push({ id: "s5-m", text: med });
  if (st.final) {
    // after the median sentence the verdict covers both H3 tests; with no median sentence, the deaths test alone
    if (h3) out.push({ id: "s5-d", text: med ? h3BothText(sig("H3a"), sig("H3b")) : h3DeathsText(sig("H3a")) });
    out.push({ id: "s5-e", text: h1Text(h1Kind) });
  } else {
    out.push({ id: "s5-r", text: `The registered tests run at seven days, on ${monthDay(st.due7)}.` });
  }
  if (fSaid) out.push({ id: "s5-f", text: "One exploratory finding: by plain top-ten share, the tokens that looked best distributed died most." });
  if (st.final) out.push({ id: "s5-g", text: countText(K, nTests(st)) });
  return out;
}
const s6 = () => [
  { id: "s6-a", text: "CoinGecko's on-chain API does the heavy lifting: top holders with profit and loss, wallet transfers, trades and balances, the megafilter that defined the cohort, and price and holder history for the outcomes." },
  { id: "s6-b", text: "Solana RPC adds first-funder tracing and the full holder list." },
];
function s7(f) {
  const r = f.method?.s1Relays;
  return [
    r ? { id: "s7-a", text: `Merging links were audited by hand: relay funding, ${r.k} of ${r.n}.` } : { id: "s7-a", text: "Merging links were audited by hand." },
    { id: "s7-b", text: "Signals that failed the audit are shown but never merge wallets on their own." },
  ];
}
const s8 = () => [
  { id: "s8-a", text: "Holder X-Ray." },
  { id: "s8-b", text: "Open source, live now.", pron: { live: "lˈaɪv" } },
  { id: "s8-c", text: "Wallets aren't people." },
];

// ---------- visuals ----------
// Web shots refer to capture.mjs ids; `focus` = list of named boxes of that shot (missing ones are skipped).
function v1(f) {
  const h = f.hero;
  return [{ at: 0, type: "hook", date: shortDate(h.scannedAt), holders: h.holders, top10: h.cgTop10, fdv: h.fdv, verdict: checkerSays(h.cgTop10), marks: { holders: ["s1-a", "holders"], top10: ["s1-a", "top ten"], fdv: ["s1-a", "valuation"], stamp: ["s1-b"] } }];
}
function v2(f) {
  const h = f.hero, fu = h.funding, segs = s2(f).map((s) => s.id);
  const callouts = [];
  if (h.e1) callouts.push(`${h.e1.wallets} of ${h.personWallets} top wallets`);
  if (fu?.spreadSec !== null && fu?.withTs === h.e1?.wallets) callouts.push(`first SOL within ${int(fu.spreadSec)} s`);
  if (fu?.distinctRelays === h.e1?.wallets) callouts.push(`${fu.distinctRelays} relays`);
  if (fu?.roots === 1) callouts.push("1 funding wallet");
  const out = [{ at: 0, type: "graph", shot: "hero.map", symbol: h.symbol, callouts, reveal: [0, 0.85] }];
  if (segs.includes("s2-c")) {
    out.push({ at: segs.indexOf("s2-c"), type: "web", shot: "hero.e1", focus: ["summary>arrivals", "evidence>evCard", "evCard>txs"] });
  }
  return out;
}
function v3(f) {
  const h = f.hero, a = anchorOf(f);
  return [{ at: 0, type: "after", symbol: h.symbol, hours: a ? anchorHours(f) : null, fdvScan: h.fdv ?? null, fdvNow: a?.fdv ?? null, holdersScan: h.holders ?? null, holdersNow: a?.holders ?? null, date: a ? shortDate(a.at) : null, marks: { fdv: ["s3-a", "valuation"], people: ["s3-b"] } }];
}
function v3b(f) {
  const c = f.case2;
  if (!c?.drop) return [];
  const out = [];
  if (c.price?.length >= 2) {
    out.push({
      at: 0, type: "price", symbol: c.symbol, series: c.price,
      scan: c.scannedAt && c.fdvScan ? { at: c.scannedAt, label: `scanned ${shortDate(c.scannedAt)} · FDV ${usdM(c.fdvScan)}` } : null,
      shown: { at: c.shownAt, label: "shown on the home page as still live", value: `FDV ${usdM(c.fdvShown)}` },
      drop: { at: c.drop.at, value: `${new Date(c.drop.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })} · FDV ${usdM(c.drop.fdv)}` },
      marks: { shown: ["s3b-b", "still live"], drop: ["s3b-c", "valuation"] },
    });
  }
  return out;
}
function v4(f) {
  const ids = s4(f).map((s) => s.id);
  const at = (id) => Math.max(0, ids.indexOf(id));
  const out = [{ at: 0, type: "typing", shot: "home.typing" }];
  if (!f.live) return out;
  // First pass: the Holders table: who the top holders are, CoinGecko's trade columns ("no DEX buys"), first funder.
  out.push({ at: at("s4-b"), type: "web", shot: "live.holders", focus: ["holders", "cgCols>noDex", "funder"] });
  out.push({ at: at("s4-c"), type: "graph", shot: "live.map", symbol: f.live.symbol, callouts: [], reveal: [0, 0.45], fast: true });
  out.push({ at: at("s4-c"), frac: 0.5, type: "web", shot: "live.e1", focus: ["evidence>evCard", "evCard>txs"] });
  if (ids.includes("s4-d")) out.push({ at: at("s4-d"), type: "web", shot: "live.top", focus: ["checker>checkerTop10", "checker>checkerLine"] });
  if (ids.includes("s4-e")) {
    out.push({ at: at("s4-e"), type: "web", shot: "live.top", focus: ["xray>xrayHead", "xray>beyond", "xray>xrayNote"] });
    if (f.liveDeep && (!f.liveDeep.collapsed || f.live.past)) out.push({ at: at("s4-e"), frac: 0.5, type: "web", shot: "live.deep", focus: ["estimate", "detail"] });
  }
  return out;
}
function v5(f) {
  const { st, h, h3, reg, fSaid } = s5Parts(f);
  const ids = s5(f).map((x) => x.id), a0 = s5(f)[0].text;
  const at = (id) => ids.indexOf(id); // -1 = that sentence was not said; its visual is dropped too
  const tag = st.final ? "7-day results" : h ? `${horizonLabel(h)}, preliminary` : "awaiting outcomes";
  const syn = f.report?.syntheticV12;
  const qEnd = a0.indexOf("? ") + 2;
  const out = [{ at: 0, type: "question", text: "Is this rare?" }];
  // Registered engine first: "42 / 250", then the product engine's count.
  out.push({
    at: 0, frac: qEnd > 1 ? qEnd / a0.length : 0.2, type: "study", cohort: st.cohort, t0: shortDate(st.t0), hypotheses: TEST_IDS.slice(0, nTests(st)),
    hypLabel: "registered tests, before any outcome", synthetic: { n: st.syntheticV1, of: st.cohort }, synLabel: "flagged by the registered engine:<br>one entity holds 20+ of the 40 largest wallets",
    engineLine: syn ? `product engine v1.2: ${syn.n}` : "registered engine v1",
    tag, marks: { cohort: ["s5-a", "froze"], hyp: ["s5-a", "tests"], syn: ["s5-b"] },
  });
  if (h3) {
    const groups = [{ title: "registered engine v1", accent: "ray", bars: [{ label: "flagged", ...h3.syn }, { label: "rest", ...h3.rest }] }];
    const e4 = e4Split(f, h);
    if (e4) groups.push({ title: "product engine v1.2", chip: "exploratory", accent: "hidden", bars: [{ label: "flagged", ...e4.syn }, { label: "rest", ...e4.rest }] });
    // The median returns sit next to the registered bars while the median sentence is said (only then: the cut for X
    // drops that sentence and must not show its figures).
    if (at("s5-m") >= 0) groups[0].bars.forEach((b) => { b.note = b.ret === null ? null : `median ${b.ret < 0 ? "\u2212" : "+"}${retFigure(b.ret)}`; });
    out.push({ at: at("s5-c"), type: "bars", pct: true, title: "H3 · share of tokens dead", sub: "synthetic holder base vs the rest", tag, groups, foot: f.deathDefinition, ...(at("s5-m") >= 0 ? { marks: { noteIn: ["s5-m"], noteOut: [ids[at("s5-m") + 1] ?? "s5-m"] } } : {}) });
  }
  const g = (st.groups ?? []).filter((x) => x.k !== null && x.kn);
  const h1At = st.final ? at("s5-e") : -1; // preliminary: no H1 chart; the tests table holds the whole "seven days" sentence (11-dic (c) §1.3)
  if (g.length >= 2 && h1At >= 0) out.push({ at: h1At, type: "bars", pct: true, title: "H1 · share dead by hidden concentration", sub: "group · range in pts · ties never split · registered engine v1", tag, groups: [{ accent: "ray", bars: g.map((x) => ({ label: [x.label, x.lo !== null && x.hi !== null && (x.lo === x.hi ? `${x.lo}` : `${x.lo}–${x.hi}`)].filter(Boolean).join(" · "), k: x.k, n: x.kn })) }] });
  if (fSaid) {
    const e1 = (st.e1 ?? []).filter((x) => x.d[h]);
    out.push({ at: at("s5-f"), type: "bars", pct: true, title: "Exploratory · share dead by tenth of naive top-10", sub: "least concentrated → most · not pre-registered", tag, groups: [{ accent: "hidden", bars: e1.map((x) => ({ label: x.label ?? "", ...x.d[h] })) }] });
  }
  // The five registered tests with their Holm-adjusted p (or "no result yet").
  const rows = reg.length
    ? reg.map((t) => ({ id: t.id, claim: t.label ?? "", value: t.pHolm !== null ? `p (Holm) ${pvalShort(t.pHolm)}` : "n/a", sig: t.significant }))
    : TEST_IDS.slice(0, nTests(st)).map((id) => ({ id, claim: { H1a: "more hidden concentration → lower 7-day return", H1b: "more hidden concentration → more deaths", H2: "entities selling in 48 h → lower return after", H3a: "synthetic holder base → more deaths", H3b: "synthetic holder base → lower 7-day return" }[id], value: "no result yet", sig: null }));
  const testsAt = st.final ? { at: at("s5-g") } : { at: at("s5-r") };
  out.push({ ...testsAt, type: "tests", tag: st.final ? tag : `results on ${shortDate(st.due7)}`, title: `${rows.length} registered tests · registered engine v1`, rows, summary: null });
  return out.filter((v) => v.at >= 0).sort((x, y) => x.at - y.at || (x.frac ?? 0) - (y.frac ?? 0));
}
// Scene 6 (Addendum 11-dic (c) §1.4): the real routes (abbreviated as in the README), in the order the voice names
// them, each with its use; the count is the CoinGecko endpoint templates the code calls.
const v6 = (f) => [{
  at: 0, type: "sources", nCg: f.cgEndpoints?.length ?? null, nOnchain: f.cgEndpoints?.filter((e) => e.startsWith("/onchain/")).length ?? null,
  cg: [
    ["tokens/{mint}/top_holders (PnL)", "who bought, at what cost", "top holders"],
    ["wallets/{wallet}/transfers", "how tokens arrived and left", "wallet transfers"],
    ["wallets/{wallet}/trades, /balances", "DEX buys and sells", "trades and balances"],
    ["pools/megafilter", "defined the cohort", "megafilter"],
    ["tokens/{mint}/ohlcv, /holders_chart", "the outcomes", "price and holder history"],
  ],
  rpc: [
    ["getTransactionsForAddress", "first SOL funder, through relays", "first-funder"],
    ["getProgramAccounts", "every holder on chain", "full holder list"],
  ],
  marks: { cg0: ["s6-a", "top holders"], cg1: ["s6-a", "wallet transfers"], cg2: ["s6-a", "trades and balances"], cg3: ["s6-a", "megafilter"], cg4: ["s6-a", "price and holder history"], rpc: ["s6-b"], rpc0: ["s6-b", "first-funder"], rpc1: ["s6-b", "full holder list"] },
}];
function v7(f) { return [{ at: 0, type: "rigor", m: f.method, marks: { weak: ["s7-b"] } }]; }
function v8(f) { return [{ at: 0, type: "close", url: PROD_HOST, repo: f.repo.replace(/^https?:\/\//, ""), handle: f.handle, marks: { b: ["s8-b"], c: ["s8-c"] } }]; }

export const scenes = [
  { id: "s1", name: "Opening", narration: s1, visuals: v1, lead: 0.6 },
  { id: "s2", name: "UBF entity", narration: s2, visuals: v2, note: true, url: (f) => `${f.base.replace(/^https?:\/\//, "")}/t/${f.hero.mint}` },
  { id: "s3", name: "What happened", narration: s3, visuals: v3 },
  { id: "s3b", name: "Second case", narration: s3b, visuals: v3b },
  { id: "s4", name: "Live demo", narration: s4, visuals: v4, note: true },
  { id: "s5", name: "Study", narration: s5, visuals: v5 },
  { id: "s6", name: "Data sources", narration: s6, visuals: v6 },
  { id: "s7", name: "Rigor", narration: s7, visuals: v7 },
  { id: "s8", name: "Close", narration: s8, visuals: v8, tail: 1.6 },
];

/** Teaser (1080×1080, no voice): scenes 1–3 with big on-screen text instead of narration. */
export function teaser(f) {
  const h = f.hero, s = h.since, fu = h.funding;
  return [
    { dur: 8.5, visual: { ...v1(f)[0], marks: { holders: 0.8, top10: 2.2, fdv: 3.6, stamp: 5.2 } }, captions: [] },
    {
      dur: 10, visual: { ...v2(f)[0], reveal: [0.05, 0.7] },
      captions: [
        [0.3, 4.8, "Who funded those wallets?"],
        [5, 10, join(h.e1 && `${h.e1.wallets} top wallets:`, fu?.roots === 1 && "one funder", fu?.withTs === h.e1?.wallets && fu?.spreadSec !== null && `· first SOL within ${int(fu.spreadSec)} s`)],
      ],
    },
    { dur: 8.5, visual: { ...v3(f)[0], marks: { fdv: 1.0, people: 4.2 } }, captions: [[5.6, 8.5, PROD_HOST]] },
  ];
}

/** Thumbnail (Addendum 11-dic §1.4): the contrast, checker figures in grey vs the entity in orange, with the graph. */
export function thumbVisual(f) {
  const h = f.hero;
  return { type: "contrast", shot: "hero.map", left: `${int(h.holders)} holders · top 10: ${pctShort1(h.cgTop10)}`, right: `${h.e1?.wallets ?? h.largestEntityWallets} of ${h.personWallets} top wallets: one entity`, symbol: h.symbol };
}

export const NOTE = "Linked = probable common control, not identity";
export { pctShort1 };
