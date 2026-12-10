// Small, dependency-free statistics used by the pre-registered study (docs/PREREG.md).
// Every function is pure and covered by tests/stats.test.ts.

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Average ranks (1-based), ties get the mean rank. */
export function ranks(xs: number[]): number[] {
  const idx = xs.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
  const r = new Array<number>(xs.length);
  let i = 0;
  while (i < idx.length) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) r[idx[k][1]] = avg;
    i = j + 1;
  }
  return r;
}

function pearson(a: number[], b: number[]): number {
  const n = a.length;
  const ma = a.reduce((s, x) => s + x, 0) / n;
  const mb = b.reduce((s, x) => s + x, 0) / n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

/** Standard normal CDF (Abramowitz–Stegun 7.1.26 via erf), |error| < 1.5e-7. */
export function normCdf(z: number): number {
  const t = 1 / (1 + 0.3275911 * (Math.abs(z) / Math.SQRT2));
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  return z >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

/** Student t CDF via the regularized incomplete beta function. */
export function tCdf(t: number, df: number): number {
  const x = df / (df + t * t);
  const ib = incBeta(x, df / 2, 0.5);
  return t >= 0 ? 1 - ib / 2 : ib / 2;
}

function lgamma(z: number): number {
  const g = 7;
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - lgamma(1 - z);
  z -= 1;
  let x = c[0];
  for (let i = 1; i < g + 2; i++) x += c[i] / (z + i);
  const t = z + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
}

function incBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  if (x < (a + 1) / (a + b + 2)) return (bt * betacf(x, a, b)) / a;
  return 1 - (bt * betacf(1 - x, b, a)) / b;
}

function betacf(x: number, a: number, b: number): number {
  let c = 1, d = 1 - ((a + b) * x) / (a + 1);
  if (Math.abs(d) < 1e-30) d = 1e-30;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 200; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((a - 1 + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30;
    c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30;
    d = 1 / d; h *= d * c;
    aa = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + 1 + m2));
    d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30;
    c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 3e-12) break;
  }
  return h;
}

/** Spearman rho with a one-sided p-value for H1: rho < 0 (t approximation, n - 2 df). */
export function spearmanNegative(x: number[], y: number[]): { rho: number; p: number; n: number } {
  const n = x.length;
  if (n < 4) return { rho: NaN, p: NaN, n };
  const rho = pearson(ranks(x), ranks(y));
  const r = Math.max(-0.999999, Math.min(0.999999, rho));
  const t = r * Math.sqrt((n - 2) / (1 - r * r));
  return { rho, p: tCdf(t, n - 2), n };
}

function logChoose(n: number, k: number) {
  return lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1);
}

/**
 * Fisher exact test, one-sided: is the event rate in group A greater than in group B?
 * a = events in A, nA = size of A, b = events in B, nB = size of B.
 */
export function fisherGreater(a: number, nA: number, b: number, nB: number): number {
  const K = a + b;
  const N = nA + nB;
  const lo = Math.max(0, K - nB);
  const hi = Math.min(K, nA);
  const pmf = (k: number) => Math.exp(logChoose(nA, k) + logChoose(nB, K - k) - logChoose(N, K));
  let p = 0;
  for (let k = a; k <= hi; k++) if (k >= lo) p += pmf(k);
  return Math.min(1, p);
}

/** Mann–Whitney U, one-sided: are values in A stochastically smaller than in B? Normal approx. with tie correction. */
export function mannWhitneyLess(A: number[], B: number[]): { u: number; p: number; nA: number; nB: number } {
  const nA = A.length, nB = B.length;
  if (!nA || !nB) return { u: NaN, p: NaN, nA, nB };
  const r = ranks([...A, ...B]);
  const rA = r.slice(0, nA).reduce((s, v) => s + v, 0);
  const u = rA - (nA * (nA + 1)) / 2;
  const N = nA + nB;
  const counts = new Map<number, number>();
  for (const v of r) counts.set(v, (counts.get(v) || 0) + 1);
  let tie = 0;
  for (const c of counts.values()) tie += c ** 3 - c;
  const sd = Math.sqrt(((nA * nB) / 12) * (N + 1 - tie / (N * (N - 1))));
  if (!sd) return { u, p: 1, nA, nB };
  const z = (u - (nA * nB) / 2 + 0.5) / sd; // continuity correction toward the null
  return { u, p: normCdf(z), nA, nB };
}

/** Holm–Bonferroni adjusted p-values (same order as input). */
export function holm(ps: number[]): number[] {
  const order = ps.map((p, i) => [p, i] as const).filter(([p]) => Number.isFinite(p)).sort((a, b) => a[0] - b[0]);
  const out = ps.map(() => NaN);
  let prev = 0;
  order.forEach(([p, i], k) => {
    const adj = Math.min(1, Math.max(prev, (order.length - k) * p));
    out[i] = adj;
    prev = adj;
  });
  return out;
}

/** Deterministic PRNG (mulberry32) so published intervals are reproducible. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Percentile bootstrap 95 % interval of the median. */
export function bootstrapMedian(xs: number[], reps = 10_000, seed = 20261207): { median: number | null; lo: number | null; hi: number | null; n: number } {
  const n = xs.length;
  if (!n) return { median: null, lo: null, hi: null, n };
  const r = rng(seed);
  const meds = new Float64Array(reps);
  const buf = new Array<number>(n);
  for (let i = 0; i < reps; i++) {
    for (let j = 0; j < n; j++) buf[j] = xs[Math.floor(r() * n)];
    meds[i] = median(buf)!;
  }
  meds.sort();
  return { median: median(xs), lo: meds[Math.floor(0.025 * reps)], hi: meds[Math.ceil(0.975 * reps) - 1], n };
}

/** Quantile of already sorted values (linear interpolation between order statistics, "type 7"). */
export function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return NaN;
  const h = (sorted.length - 1) * q;
  const lo = Math.floor(h);
  const hi = Math.ceil(h);
  return sorted[lo] + (h - lo) * (sorted[hi] - sorted[lo]);
}

/**
 * Splits values into at most k groups by value, never splitting a tie (Addendum 10-dic §1.1): cut points are the
 * i/k quantiles of the values and a value goes to group #{cuts below it}, so equal values always share a group.
 * Groups can differ in size; empty groups are kept out. Returns the original group index (0 … k−1) of each value.
 */
export function tieSafeGroups(values: number[], k: number): number[] {
  const s = [...values].sort((a, b) => a - b);
  const cuts = Array.from({ length: k - 1 }, (_, i) => quantile(s, (i + 1) / k));
  return values.map((v) => cuts.filter((c) => v > c).length);
}
