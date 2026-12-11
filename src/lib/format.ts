export const usd = (x: number | null | undefined, digits = 0) => {
  if (x === null || x === undefined || !Number.isFinite(x)) return "unknown";
  const a = Math.abs(x);
  if (a >= 1e9) return `$${(x / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `$${(x / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `$${(x / 1e3).toFixed(1)}K`;
  if (a > 0 && a < 0.01) return `$${x.toPrecision(3)}`;
  return `$${x.toFixed(digits)}`;
};
export const pct = (x: number | null | undefined, d = 1) => (x === null || x === undefined ? "unknown" : `${x.toFixed(d)}%`);
export const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
export const solscanAcc = (a: string) => `https://solscan.io/account/${a}`;
export const solscanTx = (s: string) => `https://solscan.io/tx/${s}`;
export const ago = (ts: number) => {
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 90) return "just now";
  if (s < 5400) return `${Math.round(s / 60)} min ago`;
  if (s < 129600) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
};

/** Valuations in millions: one decimal from $10M ($141.6M), two below ($2.51M); usd() otherwise. */
export const fdvUsd = (x: number | null | undefined) =>
  x !== null && x !== undefined && Number.isFinite(x) && Math.abs(x) >= 1e6 && Math.abs(x) < 1e9 ? `$${(x / 1e6).toFixed(Math.abs(x) >= 1e7 ? 1 : 2)}M` : usd(x);

/** "9–10 Dec" / "11 Dec" for two UTC days (YYYY-MM-DD) of the same month. */
export const dayRange = (from: string, to: string) => {
  const m = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleString("en-GB", { month: "short", timeZone: "UTC" });
  const dd = (d: string) => Number(d.slice(8, 10));
  return from === to ? `${dd(from)} ${m(from)}` : m(from) === m(to) ? `${dd(from)}–${dd(to)} ${m(to)}` : `${dd(from)} ${m(from)} – ${dd(to)} ${m(to)}`;
};
