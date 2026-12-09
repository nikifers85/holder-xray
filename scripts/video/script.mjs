// THE SCRIPT of the demo video: 8 scenes, each with
//   narration(f)  → [{ id, text }]  one sentence per segment; text is built ONLY from the facts `f`
//                   (facts.mjs). A clause whose figure is unknown is dropped, never guessed.
//   visuals(f)    → [{ at, type, ... }]  what is on screen; `at` = index of the narration segment the
//                   visual starts with (0 = scene start). Types are drawn by stage.html.
//   note          → keep "probable common control, not identity" on screen for the whole scene.
// Segment ids (e.g. "s2-b") are also the file names for human voice overrides in video/voice/.
// On 14 Dec, when /api/study/results marks the 7-day horizon ready, scene 5 switches to the final
// verdicts by itself.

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
const pval = (p) => (p === null || p === undefined ? null : p < 0.001 ? "below 0.001" : p.toFixed(p < 0.01 ? 3 : 2));
const pvalShort = (p) => (p === null || p === undefined ? "n/a" : p < 0.001 ? "< 0.001" : p.toFixed(3));
const checkerSays = (cg) => (cg === null || cg === undefined ? null : cg < 20 ? "well distributed" : cg < 50 ? "moderately concentrated" : "concentrated");
const horizonLabel = (h) => `${h}-day`;
const join = (...parts) => parts.filter(Boolean).join(" ");

// ---------- study wording ----------
function deathPhrase(k, n) { return `${int(k)} of ${int(n)}`; }

/**
 * Verdict from the deciding Holm-adjusted p-values (α = 0.05), same rule as /report (src/lib/verdicts.ts):
 * H1 is decided by its primary Spearman test; H3 is supported if either of its two tests is.
 */
function verdict(ps) {
  const known = ps.filter((p) => p !== null && p !== undefined && Number.isFinite(p));
  if (!known.length) return null;
  return known.some((p) => p < 0.05) ? "supported" : "not supported";
}
export function studyResults(f) {
  const st = f.study;
  const t = st.tests;
  const hyps = [];
  if (st.hypotheses.includes("H1")) hyps.push({ id: "H1", claim: "more hidden concentration, more deaths and lower returns", ps: [t.h1Spearman?.pHolm] });
  if (st.hypotheses.includes("H2")) hyps.push({ id: "H2", claim: "entities selling in the first 48 hours, lower returns after", ps: [t.h2MannWhitney?.pHolm] });
  if (st.hypotheses.includes("H3")) hyps.push({ id: "H3", claim: "a synthetic holder base, more deaths and lower returns", ps: [st.h3?.fisher?.pHolm, st.h3?.mannWhitney?.pHolm] });
  return hyps.map((h) => ({ ...h, verdict: verdict(h.ps) }));
}
/** Exploratory E1 (deaths by decile of naive top-10) at a horizon: least vs most concentrated decile. */
function e1At(f, h) {
  const rows = f.report?.e1 ?? [];
  if (rows.length < 2) return null;
  const a = rows[0].d[h], b = rows.at(-1).d[h];
  return a && b ? { low: a, high: b, lowLabel: rows[0].label, highLabel: rows.at(-1).label } : null;
}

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
  const st = f.study, syn = f.report?.syntheticV12;
  const out = [{ id: "s5-a", text: `Is this rare? On ${monthDay(st.t0)} I froze ${int(st.cohort)} new launchpad tokens and pre-registered ${word(st.hypotheses.length)} hypotheses before any outcome existed.` }];
  if (syn) out.push({ id: "s5-b", text: `In ${syn.n} of them, one entity holds ${syn.minWallets} or more of the ${syn.top} largest wallets.` });
  if (st.final) {
    const ids = ["s5-c", "s5-d", "s5-e"];
    studyResults(f).forEach((h, i) => {
      if (!h.verdict) return;
      const ps = h.ps.map(pval).filter(Boolean);
      out.push({ id: ids[i], text: `${h.id}, ${h.claim}: ${h.verdict}, adjusted p ${ps.join(" and ")}.` });
    });
    const e = e1At(f, 7);
    if (e) out.push({ id: "s5-f", text: `Exploratory, not pre-registered: by top-ten share, ${deathPhrase(e.low.k, e.low.n)} of the least concentrated tokens died within seven days, against ${deathPhrase(e.high.k, e.high.n)} of the most concentrated.` });
  } else if (st.latestH) {
    const q = st.quintiles, q1 = q[0], q5 = q.at(-1);
    out.push({ id: "s5-c", text: `The tests run at seven days, on ${monthDay(st.due7)}, so there is no verdict yet.` });
    if (q1 && q5 && q1.n && q5.n) {
      const dir = q5.deaths / q5.n > q1.deaths / q1.n ? "the direction the first hypothesis predicts" : "the opposite of what the first hypothesis predicts";
      out.push({ id: "s5-d", text: `${horizonLabel(st.latestH)} data, preliminary: ${deathPhrase(q1.deaths, q1.n)} tokens with the least hidden concentration died, against ${deathPhrase(q5.deaths, q5.n)} with the most, ${dir}.` });
    }
    const e = e1At(f, st.latestH);
    if (e) out.push({ id: "s5-e", text: `By top-ten share, deaths fall from ${deathPhrase(e.low.k, e.low.n)} in the least concentrated tenth to ${deathPhrase(e.high.k, e.high.n)} in the most.` });
  } else {
    out.push({ id: "s5-c", text: `The tests run at seven days, on ${monthDay(st.due7)}, so there is no verdict yet.` });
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
    r ? { id: "s7-a", text: `Links were audited by hand: relay funding, ${r.k} of ${r.n}.` } : { id: "s7-a", text: "Links were audited by hand." },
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
  out.push({ at: at("s4-b"), type: "web", shot: "live.top", focus: ["header", "checker>checkerTop10", "xray>xrayHead"] });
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
  const st = f.study, ids = s5(f).map((s) => s.id);
  const at = (id) => ids.indexOf(id); // -1 = that sentence was dropped; its visual is dropped too
  const h = st.final ? 7 : st.latestH;
  const tag = st.final ? "7-day results" : h ? `${horizonLabel(h)}, preliminary` : "awaiting outcomes";
  const syn = f.report?.syntheticV12;
  const out = [{
    at: 0, type: "study", cohort: st.cohort, t0: shortDate(st.t0), hypotheses: st.hypotheses,
    synthetic: syn ? { n: syn.n, of: syn.of } : null, engineLine: syn ? `engine v1.2 · registered engine v1: ${st.syntheticV1}` : `registered engine v1: ${st.syntheticV1}`,
    tag, marks: { cohort: ["s5-a", "froze"], hyp: ["s5-a", "hypotheses"], syn: ["s5-b"] },
  }];
  if (h) {
    const q = st.final ? null : st.quintiles; // at 7 days the verdict card carries the tests; the chart shows deaths per quintile either way
    const bars = (q ?? st.quintiles).map((x) => ({ label: `Q${x.q}`, k: x.deaths, n: x.n }));
    out.push({ at: at(st.final ? "s5-c" : "s5-d"), type: "bars", title: "Deaths by fifth of hidden concentration", sub: "Q1 = least hidden concentration · Q5 = most · registered engine v1", tag, bars, accent: "ray" });
    const rows = f.report?.e1 ?? [];
    const e = rows.map((r) => ({ label: r.label, k: r.d[h]?.k, n: r.d[h]?.n })).filter((x) => x.k !== undefined && x.n);
    if (e.length) out.push({ at: at(st.final ? "s5-f" : "s5-e"), type: "bars", title: "Exploratory: deaths by tenth of naive top-10", sub: "D1 = least concentrated · D10 = most · not pre-registered", tag, bars: e, accent: "hidden" });
  }
  if (st.final) {
    // 7-day results: quintile chart while H1 is read, the verdict card from the next hypothesis on.
    const res = studyResults(f).filter((r) => r.verdict);
    const next = ["s5-d", "s5-e"].find((id) => ids.includes(id));
    if (res.length) out.push({ at: next ? at(next) : at("s5-c"), frac: next ? 0 : 0.5, type: "verdicts", tag, rows: res.map((r) => ({ id: r.id, claim: r.claim, verdict: r.verdict, p: r.ps.filter((p) => p !== null && p !== undefined).map(pvalShort).join(" · ") })) });
    out.sort((a, b) => a.at - b.at || (a.frac ?? 0) - (b.frac ?? 0));
  } else {
    out.push({ at: at("s5-c"), type: "verdicts", tag: `verdicts on ${shortDate(st.due7)}`, rows: st.hypotheses.map((id) => ({ id, claim: { H1: "more hidden concentration → more deaths, lower returns", H2: "entities selling in 48 h → lower returns after", H3: "synthetic holder base → more deaths, lower returns" }[id], verdict: "no verdict yet", p: "" })) });
    out.sort((a, b) => a.at - b.at);
  }
  return out.filter((v) => v.at >= 0);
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
