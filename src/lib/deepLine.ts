// One-line summary of a Deep X-ray result, shared by the token page, the OG card and the home page.
// Shown only when the estimate means something: a finished run, enough traced wallets and a token that
// has not collapsed since the scan (a collapsed token is explained in the Deep X-ray section itself).

type DeepLike = {
  status?: string;
  tailHolders: number;
  traced: number;
  estimate: { share: number; lo: number; hi: number } | null;
};

export const DEEP_MIN_TRACED = 20;

const pc = (x: number) => `${Math.round(x * 100)}%`;

export function deepRange(res: DeepLike | null | undefined, collapsed = false): string | null {
  if (!res || (res.status && res.status !== "done") || !res.estimate || collapsed) return null;
  if (res.traced < DEEP_MIN_TRACED || res.tailHolders <= 0) return null;
  const { lo, hi } = res.estimate;
  return pc(lo) === pc(hi) ? pc(lo) : `${pc(lo).replace("%", "")}–${pc(hi)}`;
}

/** "Beyond the top 40: an estimated 94–100% of 2,729 smaller holders share a first funder" */
export function deepLine(res: DeepLike | null | undefined, collapsed = false): string | null {
  const range = deepRange(res, collapsed);
  if (!range || !res) return null;
  return `Beyond the top 40: an estimated ${range} of ${res.tailHolders.toLocaleString("en-US")} smaller holders share a first funder`;
}
