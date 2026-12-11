// Spoken form of a narration sentence. espeak-ng (behind Kokoro's phonemizer, with preserve_punctuation)
// misreads figures ("2,022" → "two, zero twenty-two", "0.6" → "zero. six"), so every number is written
// out in words here and the TTS never sees a digit. Subtitles keep the digits (run.mjs uses `text`).
const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const SCALES = [[1e12, "trillion"], [1e9, "billion"], [1e6, "million"], [1e3, "thousand"]];

function below1000(n) {
  const h = Math.floor(n / 100), r = n % 100;
  const parts = [];
  if (h) parts.push(`${ONES[h]} hundred`);
  if (r) parts.push(r < 20 ? ONES[r] : TENS[Math.floor(r / 10)] + (r % 10 ? `-${ONES[r % 10]}` : ""));
  return parts.join(" ");
}
/** 2022 → "two thousand twenty-two" (integers ≥ 0). */
export function cardinal(n) {
  if (!Number.isSafeInteger(n) || n < 0) throw new Error(`cardinal: ${n}`);
  if (n === 0) return "zero";
  const parts = [];
  for (const [v, name] of SCALES) if (n >= v) { parts.push(`${below1000(Math.floor(n / v))} ${name}`); n %= v; }
  if (n) parts.push(below1000(n));
  return parts.join(" ");
}
const ORDW = { one: "first", two: "second", three: "third", five: "fifth", eight: "eighth", nine: "ninth", twelve: "twelfth" };
/** 14 → "fourteenth". */
export function ordinal(n) {
  const w = cardinal(n);
  return w.replace(/([a-z]+)$/, (last) => ORDW[last] ?? (last.endsWith("y") ? `${last.slice(0, -1)}ieth` : `${last}th`));
}
/** "0.012" → "zero point zero one two"; "1,532" → "one thousand five hundred thirty-two". */
export function numberWords(s) {
  const [i, d] = s.replace(/,/g, "").split(".");
  const head = cardinal(parseInt(i || "0", 10));
  return d ? `${head} point ${[...d].map((c) => ONES[+c]).join(" ")}` : head;
}
/** 2026 → "twenty twenty-six" (only used for years after a month name). */
function year(n) {
  const a = Math.floor(n / 100), b = n % 100;
  return b === 0 ? `${cardinal(a)} hundred` : `${cardinal(a)} ${b < 10 ? `oh ${ONES[b]}` : cardinal(b)}`;
}

const NUM = String.raw`\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|\.\d+`;
const MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December";

/** Narration text → the text the voice reads. Throws if a digit would still reach the TTS. */
export function spoken(text, id = "") {
  let t = text;
  // money: $283M, $1.2B, $5k, $1,532
  t = t.replace(new RegExp(String.raw`\$(${NUM})(?:\s*([kKMB]|thousand|million|billion)\b)?`, "g"), (_, n, u) => {
    const unit = { k: "thousand", K: "thousand", M: "million", B: "billion" }[u] ?? u;
    return `${numberWords(n)}${unit ? ` ${unit}` : ""} dollars`;
  });
  // year after a month: "December 7th, 2026" / "December 2026"
  t = t.replace(new RegExp(String.raw`\b(${MONTHS})( \d{1,2}(?:st|nd|rd|th)?,?)? (\d{4})\b`, "g"), (_, m, d, y) => `${m}${d ?? ""} ${year(+y)}`);
  // ordinals: 7th, 1st, 22nd
  t = t.replace(/\b(\d+)(st|nd|rd|th)\b/g, (_, n) => ordinal(+n));
  // identifiers: H1, H3a, E1, Q5, D10, v1.2 → "H one", "H three A", "version one point two"
  t = t.replace(/\bv(\d+(?:\.\d+)?)\b/g, (_, n) => `version ${numberWords(n)}`);
  t = t.replace(/\b([HEQD])(\d+)([ab])?\b/g, (_, l, n, s) => `${l} ${cardinal(+n)}${s ? ` ${s.toUpperCase()}` : ""}`);
  // signs, percents, ranges and plain numbers
  t = t.replace(new RegExp(String.raw`(^|[\s(])[-−](${NUM})`, "g"), (_, pre, n) => `${pre}minus ${n}`);
  t = t.replace(new RegExp(String.raw`(${NUM})\s*%`, "g"), (_, n) => `${n} percent`);
  t = t.replace(new RegExp(String.raw`(${NUM})[–-](${NUM})`, "g"), (_, a, b) => `${a} to ${b}`);
  t = t.replace(new RegExp(String.raw`(${NUM})`, "g"), (n) => numberWords(n));
  // symbols espeak would read oddly
  t = t.replace(/\s*≥\s*/g, " at least ").replace(/\s*≤\s*/g, " at most ").replace(/\s*<\s*/g, " below ").replace(/\s*>\s*/g, " above ").replace(/\s*\+\s*/g, " plus ");
  // words espeak spells out
  t = t.replace(/\bSOL\b/g, "sol").replace(/\bDEX\b/g, "dex");
  if (/\d/.test(t)) throw new Error(`FAIL: a digit would reach the TTS in ${id || "a segment"}: "${t}"`);
  return t;
}

// Homographs (Addendum 11-dic (c) §1.1): the phonemizer guesses between two pronunciations, so each one that reaches
// the TTS needs its pronunciation set in script.mjs (`pron: { word: "ipa" }` on the segment), or the build fails.
export const HOMOGRAPHS = ["live", "lives", "estimate", "estimates", "read", "lead", "leads", "close", "closes", "record", "records", "present", "presents", "separate", "separates", "use", "uses"];
const HOMO_RE = new RegExp(String.raw`\b(${HOMOGRAPHS.join("|")})\b`, "gi");
/** Marks every homograph in the spoken text as [word](/ipa/) from `pron`; throws if one has no pronunciation. */
export function fixPronunciations(say, pron = {}, id = "") {
  return say.replace(HOMO_RE, (w) => {
    const ipa = pron[w.toLowerCase()];
    if (!ipa) throw new Error(`FAIL: homograph "${w}" reaches the TTS in ${id || "a segment"} without a pronunciation (set pron in script.mjs)`);
    return `[${w}](/${ipa}/)`;
  });
}
