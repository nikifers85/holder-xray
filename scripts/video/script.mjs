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
const pct1 = (x) => `${x.toFixed(1)} percent`;
const pctShort1 = (x) => `${x.toFixed(1)}%`;
const pc0 = (x) => `${Math.round(x * 100)}`;
export function usdWords(n) {
  if (n === null || n === undefined) return null;
  if (n >= 1e9) return `${+(n / 1e9).toFixed(1)} billion dollar`;
  if (n >= 1e6) return `${Math.round(n / 1e6)} million dollar`;
  return `${int(n)} dollar`;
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
  return a?.n && b?.n ? { syn: { k: a.deaths, n: a.n }, rest: { k: b.deaths, n: b.n } } : null;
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
    h.fdv && `a ${usdWords(h.fdv)} valuation`,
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
  const s = f.hero.since;
  const out = [];
  if (s && s.fdvNow !== null) {
    const hours = Math.round((s.nowAt - s.scanAt) / 3_600_000);
    const when = hours < 72 ? `${hours} hours later` : `${Math.round(hours / 24)} days later`;
    out.push({ id: "s3-a", text: `${when}, the valuation was ${usdWords(s.fdvNow).replace(/ dollar$/, " dollars")}.` });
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
  const alive = f.study.latestH !== null; // picked among tokens not dead at the latest horizon
  if (t.cgTop10 !== null) out.push({ id: "s4-d", text: `${alive ? "This token is still trading: a" : "A"} checker sees ${pct1(t.cgTop10)} in the top ten.` });
  if (t.e1) {
    const est = d && !d.collapsed ? `, and estimates that ${pc0(d.lo) === pc0(d.hi) ? `${pc0(d.lo)} percent` : `${pc0(d.lo)} to ${pc0(d.hi)} percent`} of the smaller holders share a funder too` : "";
    out.push({ id: "s4-e", text: `X-Ray sees ${t.largestEntityWallets} of ${t.personWallets} top wallets in one entity${est}.` });
  }
  return out;
}
function s5(f) {
  const st = f.study, syn = f.report?.syntheticV12, h = studyH(f);
  const out = [{ id: "s5-a", text: `Is this rare? On ${monthDay(st.t0)} I froze ${int(st.cohort)} new launchpad tokens and pre-registered ${word(st.hypotheses.length)} hypotheses before any outcome existed.` }];
  if (syn) out.push({ id: "s5-b", text: `In ${syn.n} of them, one entity holds ${syn.minWallets} or more of the ${syn.top} largest wallets.` });
  if (st.final && st.registeredSummary) out.push({ id: "s5-c", text: `Seven-day results: ${st.registeredSummary.replace(/\.$/, "")}.` });
  else out.push({ id: "s5-c", text: `The registered tests run at seven days, on ${monthDay(st.due7)}, so there are no test results yet.` });
  if (!h) return out;
  const h3 = h3Split(f);
  if (h3) out.push({ id: "s5-d", text: `${dataLabel(f)}: ${deathPhrase(h3.syn.k, h3.syn.n)} tokens with a synthetic holder base died, against ${deathPhrase(h3.rest.k, h3.rest.n)} of the rest.` });
  const e4 = e4Split(f, h);
  if (h3 && e4) out.push({ id: "s5-e", text: `With the newer engine, exploratory: ${deathPhrase(e4.syn.k, e4.syn.n)} against ${deathPhrase(e4.rest.k, e4.rest.n)}.` });
  const g = h1Ends(f);
  if (g) out.push({ id: "s5-f", text: `By hidden concentration, ${deathPhrase(g.low.k, g.low.kn)} tokens ${g.low.hi === 0 ? "with none" : "in the lowest group"} died, against ${deathPhrase(g.high.k, g.high.kn)} in the highest group.` });
  const e1 = e1Ends(f, h);
  if (e1) {
    const part = e1.n === 10 ? "tenth" : "group";
    out.push({ id: "s5-g", text: `Exploratory, by top-ten share: ${deathPhrase(e1.low.k, e1.low.n)} died in the least concentrated ${part}, ${deathPhrase(e1.high.k, e1.high.n)} in the most.` });
  }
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
  { id: "s8-b", text: "Open source, live now." },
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
  const s = f.hero.since;
  return [{ at: 0, type: "after", symbol: f.hero.symbol, hours: s ? Math.round((s.nowAt - s.scanAt) / 3_600_000) : null, fdvScan: s?.fdvScan ?? null, fdvNow: s?.fdvNow ?? null, holdersScan: s?.holdersScan ?? null, holdersNow: s?.holdersNow ?? null, date: s ? shortDate(s.nowAt) : null, marks: { fdv: ["s3-a", "valuation"], people: ["s3-b"] } }];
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
    if (f.liveDeep && !f.liveDeep.collapsed) out.push({ at: at("s4-e"), frac: 0.5, type: "web", shot: "live.deep", focus: ["estimate", "detail"] });
  }
  return out;
}
function v5(f) {
  const st = f.study, segs = s5(f), ids = segs.map((s) => s.id);
  const at = (id) => ids.indexOf(id); // -1 = that sentence was dropped; its visual is dropped too
  const h = studyH(f);
  const tag = st.final ? "7-day results" : h ? `${horizonLabel(h)}, preliminary` : "awaiting outcomes";
  const syn = f.report?.syntheticV12;
  const a = segs[0].text, qEnd = a.indexOf("? ") + 2;
  const out = [{ at: 0, type: "question", text: "Is this rare?" }];
  out.push({
    at: 0, frac: qEnd > 1 ? qEnd / a.length : 0.2, type: "study", cohort: st.cohort, t0: shortDate(st.t0), hypotheses: st.hypotheses,
    synthetic: syn ? { n: syn.n, of: syn.of } : null, engineLine: syn ? `engine v1.2 · registered engine v1: ${st.syntheticV1}` : `registered engine v1: ${st.syntheticV1}`,
    tag, marks: { cohort: ["s5-a", "froze"], hyp: ["s5-a", "hypotheses"], syn: ["s5-b"] },
  });
  // The five registered tests, each with its Holm-adjusted p (or "no result yet").
  const reg = st.registered;
  const rows = reg?.length
    ? reg.map((t) => ({ id: t.id, claim: t.label ?? "", value: st.final && t.pHolm !== null ? `p (Holm) ${pvalShort(t.pHolm)}` : "no result yet", sig: st.final ? t.significant : null }))
    : st.hypotheses.map((id) => ({ id, claim: { H1: "more hidden concentration → more deaths, lower returns", H2: "entities selling in 48 h → lower returns after", H3: "synthetic holder base → more deaths, lower returns" }[id], value: "no result yet", sig: null }));
  out.push({ at: at("s5-c"), type: "tests", tag: st.final ? tag : `results on ${shortDate(st.due7)}`, title: reg?.length ? `${reg.length} registered tests · registered engine v1` : "Pre-registered hypotheses · registered engine v1", rows, summary: st.final ? st.registeredSummary : null });
  if (h) {
    const h3 = h3Split(f);
    if (h3) {
      const groups = [{ title: "registered engine v1", accent: "ray", bars: [{ label: "synthetic", ...h3.syn }, { label: "rest", ...h3.rest }] }];
      const e4 = e4Split(f, h);
      if (e4 && at("s5-e") >= 0) groups.push({ title: "engine v1.2", chip: "exploratory", accent: "hidden", mark: "e4", bars: [{ label: "synthetic", ...e4.syn }, { label: "rest", ...e4.rest }] });
      out.push({ at: at("s5-d"), type: "bars", title: "H3 · deaths with a synthetic holder base vs the rest", sub: "", tag, groups, marks: { e4: ["s5-e"] } });
    }
    const g = (st.groups ?? []).filter((x) => x.k !== null && x.kn);
    if (g.length >= 2) out.push({ at: at("s5-f"), type: "bars", title: "H1 · deaths by hidden concentration", sub: "group · range of hidden concentration · ties never split · registered engine v1", tag, groups: [{ accent: "ray", bars: g.map((x) => ({ label: [x.label, x.lo !== null && x.hi !== null && (x.lo === x.hi ? `${x.lo}` : `${x.lo}–${x.hi}`)].filter(Boolean).join(" · "), k: x.k, n: x.kn })) }] });
    const e1 = (st.e1 ?? []).filter((x) => x.d[h]);
    if (e1.length >= 2) out.push({ at: at("s5-g"), type: "bars", title: "Exploratory · deaths by tenth of naive top-10", sub: "least concentrated → most · not pre-registered", tag, groups: [{ accent: "hidden", bars: e1.map((x) => ({ label: x.label ?? "", ...x.d[h] })) }] });
  }
  return out.filter((v) => v.at >= 0).sort((x, y) => x.at - y.at || (x.frac ?? 0) - (y.frac ?? 0));
}
const v6 = () => [{ at: 0, type: "sources", marks: { rpc: ["s6-b"] } }];
function v7(f) { return [{ at: 0, type: "rigor", m: f.method, marks: { weak: ["s7-b"] } }]; }
function v8(f) { return [{ at: 0, type: "close", url: f.base.replace(/^https?:\/\//, ""), repo: f.repo.replace(/^https?:\/\//, ""), handle: f.handle, marks: { b: ["s8-b"], c: ["s8-c"] } }]; }

export const scenes = [
  { id: "s1", name: "Opening", narration: s1, visuals: v1, lead: 0.6 },
  { id: "s2", name: "UBF entity", narration: s2, visuals: v2, note: true, url: (f) => `${f.base.replace(/^https?:\/\//, "")}/t/${f.hero.mint}` },
  { id: "s3", name: "What happened", narration: s3, visuals: v3 },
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
    { dur: 8.5, visual: { ...v3(f)[0], marks: { fdv: 1.0, people: 4.2 } }, captions: [[5.6, 8.5, f.base.replace(/^https?:\/\//, "")]] },
  ];
}

export const NOTE = "Linked = probable common control, not identity";
export { pctShort1 };
