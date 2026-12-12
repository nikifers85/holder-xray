"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { usd } from "@/lib/format";

const isMint = (s: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s.trim());

export function Search({ autoFocus = false }: { autoFocus?: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<{ mint: string; symbol: string; name: string; liquidityUsd: number | null; fdvUsd?: number | null; volume24hUsd?: number }[]>([]);
  const [busy, setBusy] = useState(false);

  const searchable = !isMint(q) && q.trim().length >= 2;
  useEffect(() => {
    if (!searchable) return;
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(q.trim())}`).then((x) => x.json());
        setResults(r.results || []);
      } finally {
        setBusy(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [q, searchable]);
  const shown = searchable ? results : [];

  return (
    <form
      className="relative"
      onSubmit={(e) => {
        e.preventDefault();
        if (isMint(q)) router.push(`/t/${q.trim()}`);
        else if (shown[0]) router.push(`/t/${shown[0].mint}`);
      }}
    >
      <label htmlFor="q" className="sr-only">Token mint, ticker or name</label>
      <input
        id="q"
        autoFocus={autoFocus}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Paste a Solana mint, or search a ticker / name"
        className="w-full rounded-xl border border-line bg-panel px-4 py-3.5 pr-28 num text-sm placeholder:text-mute focus:border-ray outline-none"
      />
      <button className="absolute right-2 top-2 rounded-lg bg-ray px-4 py-2 text-sm font-semibold text-ink hover:brightness-110">X-ray it</button>
      {(shown.length > 0 || (busy && searchable)) && (
        <ul className="absolute z-10 mt-2 w-full rounded-xl border border-line bg-panel2 p-1 shadow-xl">
          {busy && <li className="px-3 py-2 text-sm text-mute">Searching…</li>}
          {shown.map((r) => (
            <li key={r.mint}>
              <button type="button" onClick={() => router.push(`/t/${r.mint}`)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-line">
                <span className="font-semibold">{r.symbol}</span>
                <span className="truncate text-sm text-mute">{r.name}</span>
                <span className="ml-auto shrink-0 num text-xs text-text/85" title="CoinGecko, pools in the search results">
                  {r.volume24hUsd !== undefined ? `vol 24h ${usd(r.volume24hUsd)} · ` : ""}{r.liquidityUsd !== null ? `liq ${usd(r.liquidityUsd)}` : r.fdvUsd != null ? `FDV ${usd(r.fdvUsd)}` : "liq unknown"}
                </span>
                <span className="shrink-0 num text-xs text-mute">{r.mint.slice(0, 4)}…{r.mint.slice(-4)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
