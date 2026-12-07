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
