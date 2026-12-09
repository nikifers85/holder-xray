"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { getWallets } from "@wallet-standard/app";
import type { Wallet } from "@wallet-standard/base";
import { Attribution } from "./Attribution";
import { isSolanaAddress } from "@/lib/base58";

interface Row { mint: string; symbol: string; name: string; valueUsd: number | null; scanned: boolean; naive: number | null; real: number | null; hidden: number | null; linkedShare: number | null; synthetic: boolean | null; largestWallets: number | null; scannedAt: string | null }

// A public wallet with positions worth over $1 in 17 scanned tokens (checked 9 Dec 2026 via /api/bags).
const EXAMPLE_WALLET = "MfDuWeqSHEqTFVYZ7LoexgAK9dxk7cy4DFJWjWMGVWa";

const isSolanaWallet = (w: Wallet) => w.chains.some((c) => c.startsWith("solana:")) && "standard:connect" in w.features;

// Scanned tokens always show; unscanned dust (under $1) is hidden behind a count.
const shown = (r: Row) => r.scanned || (r.valueUsd ?? 0) >= 1;

export function BagsView() {
  const [wallets, setWallets] = useState<readonly Wallet[]>([]);
  const [addr, setAddr] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const [msg, setMsg] = useState("");
  const [picker, setPicker] = useState(false);
  const [example, setExample] = useState(false);

  useEffect(() => {
    const api = getWallets();
    const update = () => setWallets(api.get().filter(isSolanaWallet));
    update();
    const off1 = api.on("register", update);
    const off2 = api.on("unregister", update);
    return () => { off1(); off2(); };
  }, []);

  async function load(a: string, isExample = false) {
    setExample(isExample);
    if (!isSolanaAddress(a)) { setState("error"); setMsg("That is not a Solana address."); return; }
    setAddr(a); setState("loading"); setRows(null);
    const r = await fetch(`/api/bags/${a}`);
    const d = await r.json();
    if (!r.ok) { setState("error"); setMsg(d.error || "Something went wrong."); return; }
    setRows(d.tokens); setState("idle");
  }

  async function connect(w: Wallet) {
    setPicker(false);
    try {
      const f = w.features["standard:connect"] as { connect: (i?: { silent?: boolean }) => Promise<{ accounts: readonly { address: string }[] }> };
      const res = await f.connect();
      const a = res.accounts[0]?.address;
      if (a) await load(a);
    } catch (e) {
      setState("error"); setMsg(`Wallet connection was cancelled or failed: ${(e as Error).message}`);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-line bg-panel p-6">
        <h1 className="text-2xl font-semibold">My bags</h1>
        <p className="mt-2 text-lg text-text/90">
          See every token in a Solana wallet ranked by how concentrated its real ownership is: the top 10 as a wallet list shows it, the top 10
          after merging wallets that on-chain evidence links, and the gap between them. Tokens not scanned yet get a link to scan them.
        </p>
        <p className="mt-2 text-mute">Read-only: we only read the public address, nothing is signed and the address is not stored.</p>
        <div className="relative mt-4 flex flex-wrap gap-2">
          <button onClick={() => setPicker((p) => !p)} aria-expanded={picker} aria-haspopup="menu" className="rounded-lg bg-ray px-4 py-2 font-semibold text-ink">
            Connect wallet
          </button>
          <button onClick={() => { setPicker(false); load(EXAMPLE_WALLET, true); }} className="rounded-lg border border-line px-4 py-2 hover:border-ray">
            Try an example wallet
          </button>
          {picker && (
            <div role="menu" className="basis-full rounded-xl border border-line bg-panel2 p-2 sm:max-w-sm">
              <p className="px-2 pb-1 text-xs uppercase tracking-[0.16em] text-mute">Solana wallets</p>
              {wallets.map((w) => (
                <button role="menuitem" key={w.name} onClick={() => connect(w)} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left hover:bg-ink">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={w.icon} alt="" width={20} height={20} />
                  {w.name}
                </button>
              ))}
              {wallets.length === 0 && <p className="px-2 py-2 text-sm text-mute">No Solana wallet extension detected (Phantom, Solflare, Backpack…). Paste an address below instead.</p>}
            </div>
          )}
        </div>
        <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); load(addr.trim()); }}>
          <input value={addr} onChange={(e) => setAddr(e.target.value)} placeholder="Solana wallet address" aria-label="Solana wallet address" className="num w-full rounded-lg border border-line bg-ink px-3 py-2 text-sm outline-none focus:border-ray" />
          <button className="rounded-lg bg-ray px-4 py-2 text-sm font-semibold text-ink">Check</button>
        </form>
      </section>

      {example && rows && (
        <p className="text-[15px] text-mute">
          Example: <span className="num">{EXAMPLE_WALLET.slice(0, 6)}…{EXAMPLE_WALLET.slice(-4)}</span>, a public wallet with positions in many scanned tokens. Balances read now from CoinGecko; rows ordered by value.
        </p>
      )}
      {state === "loading" && <div className="h-40 animate-pulse rounded-2xl border border-line bg-panel" aria-label="Loading balances" />}
      {state === "error" && <p className="rounded-xl border border-line bg-panel p-4 text-sm text-hidden">{msg}</p>}
      {rows && rows.length === 0 && <p className="rounded-xl border border-line bg-panel p-4 text-mute">No SPL tokens found in this wallet.</p>}
      {rows && rows.length > 0 && (
        <section className="overflow-x-auto rounded-2xl border border-line bg-panel p-4">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-mute">
              <tr><th className="py-2">Token</th><th className="text-right">Your value</th><th className="text-right">Linked wallet share (top 40)</th><th className="text-right">Naive → real top-10</th><th /></tr>
            </thead>
            <tbody>
              {rows.filter(shown).map((r) => (
                <tr key={r.mint} className="border-t border-line">
                  <td className="py-2"><span className="font-semibold">{r.symbol}</span> <span className="text-xs text-mute">{r.name}</span></td>
                  <td className="num text-right">{r.valueUsd === null ? "unknown" : `$${r.valueUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })}`}</td>
                  <td className="num text-right">
                    {r.linkedShare === null ? "—" : <span className={r.synthetic ? "text-hidden" : ""}>{Math.round(r.linkedShare * 100)}%</span>}
                    {r.synthetic && <span className="ml-2 rounded border border-(--color-hidden)/60 px-1.5 text-[11px] uppercase tracking-wider text-hidden">synthetic</span>}
                  </td>
                  <td className="num text-right">{r.naive === null || r.real === null ? "—" : <>{r.naive.toFixed(1)}% → <span className="text-ray">{r.real.toFixed(1)}%</span></>}</td>
                  <td className="text-right"><Link href={`/t/${r.mint}`} className="text-xs underline hover:text-ray">{r.scanned ? "open" : "scan"}</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > rows.filter(shown).length && (
            <p className="mt-2 text-xs text-mute">{rows.length - rows.filter(shown).length} unscanned tokens worth under $1 hidden.</p>
          )}
          <p className="mt-2 text-xs text-mute">A dash means the token has not been scanned yet; scanning takes up to ~90 s. Synthetic = one entity holds 20 or more of the 40 largest person wallets (engine v1.2). Linked means probable common control, not identity.</p>
          <Attribution className="mt-2" />
        </section>
      )}
    </div>
  );
}
