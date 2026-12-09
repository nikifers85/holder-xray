import type { Metrics } from "./metrics";
import type { Entity } from "./types";

// Plain-text summary from a fixed template (no LLM). Every number written into the text is
// registered in `numbers` with the metric it comes from, so a test can prove text == metrics.

export interface SummaryNumber {
  metric: string;
  value: number;
  text: string;
}

export interface Summary {
  sentences: string[];
  numbers: SummaryNumber[];
}

export const fmtPct = (x: number) => `${x.toFixed(1)}%`;
export const fmtPts = (x: number) => `${x.toFixed(1)} pts`;

export function buildSummary(symbol: string, m: Metrics, entities: Entity[]): Summary {
  const numbers: SummaryNumber[] = [];
  const n = (metric: string, value: number, text: string) => {
    numbers.push({ metric, value, text });
    return text;
  };
  const s: string[] = [];

  s.push(
    `The 10 largest ${symbol} wallets hold ${n("naiveTop10", m.naiveTop10, fmtPct(m.naiveTop10))} of the supply, ` +
      `but grouped into entities the top 10 hold at least ${n("realTop10", m.realTop10, fmtPct(m.realTop10))}.`,
  );
  if (m.hiddenConcentration > 0) {
    s.push(`That is at least ${n("hiddenConcentration", m.hiddenConcentration, fmtPts(m.hiddenConcentration))} of concentration the wallet view does not show.`);
  } else if (!m.fundingAvailable) {
    s.push(`First SOL funders were not traced on this scan, so links through a shared funder are not measured: this is not "no hidden concentration".`);
  } else {
    s.push(`No hidden concentration was found among the wallets we could trace.`);
  }
  if (m.largestEntity && m.largestEntity.wallets > 1) {
    const e = entities[0];
    s.push(
      `The largest entity spreads ${n("largestEntity.pct", m.largestEntity.pct, fmtPct(m.largestEntity.pct))} of the supply ` +
        `across ${n("largestEntity.wallets", m.largestEntity.wallets, String(m.largestEntity.wallets))} linked wallets` +
        `${e && e.behavior.state !== "unknown" ? ` and is ${e.behavior.state}` : ""}.`,
    );
  }
  if (m.newWalletPct !== null && m.newWalletPct > 0) {
    s.push(`Wallets first funded in the last 7 days hold ${n("newWalletPct", m.newWalletPct, fmtPct(m.newWalletPct))}.`);
  }
  s.push(
    `Coverage: ${n("traced", m.traced, String(m.traced))} of ${n("personsAnalyzed", m.personsAnalyzed, String(m.personsAnalyzed))} holder wallets traced, ` +
      `covering ${n("analyzedPct", m.analyzedPct, fmtPct(m.analyzedPct))} of the supply.`,
  );
  return { sentences: s.slice(0, 5), numbers };
}

/** Returns a list of problems; empty when every number in the text matches its metric. */
export function validateSummary(summary: Summary, metrics: Metrics): string[] {
  const problems: string[] = [];
  const text = summary.sentences.join(" ");
  const declared = summary.numbers.map((x) => x.text);
  // every numeric token in the text must be a declared number
  const tokens = text.match(/\d+(?:\.\d+)?(?:%| pts)?/g) || [];
  const remaining = [...declared];
  for (const t of tokens) {
    if (t === "10" || t === "7") continue; // template constants ("top 10", "7 days")
    const i = remaining.findIndex((d) => d === t || d.startsWith(t));
    if (i < 0) problems.push(`number "${t}" in text is not a declared metric`);
    else remaining.splice(i, 1);
  }
  // every declared number must equal its metric
  for (const x of summary.numbers) {
    const v = getPath(metrics, x.metric);
    if (typeof v !== "number") problems.push(`metric ${x.metric} missing`);
    else if (Math.abs(v - x.value) > 1e-9) problems.push(`metric ${x.metric}: text ${x.value} != metric ${v}`);
    else if (!text.includes(x.text)) problems.push(`declared "${x.text}" not in text`);
  }
  return problems;
}

function getPath(o: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, k) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[k] : undefined), o);
}
