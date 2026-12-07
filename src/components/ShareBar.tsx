"use client";
import { useState, useSyncExternalStore } from "react";

const noop = () => () => {};

export function ShareBar({ mint, symbol, naive, real, hidden }: { mint: string; symbol: string; naive: number; real: number; hidden: number }) {
  const [copied, setCopied] = useState(false);
  // The absolute origin is only known in the browser; set it after hydration so server and client HTML match.
  const origin = useSyncExternalStore(noop, () => window.location.origin, () => "");
  const url = `${origin}/t/${mint}`;
  const text = `$${symbol}: naive top-10 holders ${naive.toFixed(1)}% → real top-10 ${real.toFixed(1)}% once linked wallets are grouped (+${hidden.toFixed(1)} pts hidden, at least). Evidence on-chain:`;
  const x = `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
  const embed = `<iframe src="${url.replace("/t/", "/embed/")}" width="460" height="190" style="border:0" title="Holder X-Ray ${symbol}"></iframe>`;
  return (
    <div className="flex flex-wrap gap-2 text-sm">
      <a href={x} target="_blank" rel="noopener" className="rounded-lg border border-line px-3 py-1.5 hover:border-ray">Share on X</a>
      <button
        onClick={() => navigator.clipboard.writeText(embed).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}
        className="rounded-lg border border-line px-3 py-1.5 hover:border-ray"
      >
        {copied ? "Embed code copied" : "Copy embed"}
      </button>
    </div>
  );
}
