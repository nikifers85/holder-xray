"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { getWallets } from "@wallet-standard/app";
import type { Wallet } from "@wallet-standard/base";
import { Attribution } from "./Attribution";
import { isSolanaAddress } from "@/lib/base58";

interface Row { mint: string; symbol: string; name: string; valueUsd: number | null; scanned: boolean; naive: number | null; real: number | null; hidden: number | null; scannedAt: string | null }

const isSolanaWallet = (w: Wallet) => w.chains.some((c) => c.startsWith("solana:")) && "standard:connect" in w.features;

export function BagsView() {
  const [wallets, setWallets] = useState<readonly Wallet[]>([]);
  const [addr, setAddr] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    const api = getWallets();
    const update = () => setWallets(api.get().filter(isSolanaWallet));
    update();
    const off1 = api.on("register", update);
    const off2 = api.on("unregister", update);
    return () => { off1(); off2(); };
  }, []);

  async function load(a: string) {
    if (!isSolanaAddress(a)) { setState("error"); setMsg("That is not a Solana address."); return; }
    setAddr(a); setState("loading"); setRows(null);
    const r = await fetch(`/api/bags/${a}`);
    const d = await r.json();
    if (!r.ok) { setState("error"); setMsg(d.error || "Something went wrong."); return; }
    setRows(d.tokens); setState("idle");
  }

  async function connect(w: Wallet) {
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
        <p className="mt-2 text-mute">Rank the tokens in a wallet by hidden concentration. Read-only: we only read the public address, nothing is signed and the address is not stored.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {wallets.map((w) => (
            <button key={w.name} onClick={() => connect(w)} className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 hover:border-ray">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={w.icon} alt="" width={20} height={20} />
              Connect {w.name}
            </button>
          ))}
          {wallets.length === 0 && <p className="text-sm text-mute">No Solana wallet extension detected. Paste an address instead.</p>}
        </div>
        <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); load(addr.trim()); }}>
          <input value={addr} onChange={(e) => setAddr(e.target.value)} placeholder="Solana wallet address" aria-label="Solana wallet address" className="num w-full rounded-lg border border-line bg-ink px-3 py-2 text-sm outline-none focus:border-ray" />
          <button className="rounded-lg bg-ray px-4 py-2 text-sm font-semibold text-ink">Check</button>
        </form>
      </section>

      {state === "loading" && <div className="h-40 animate-pulse rounded-2xl border border-line bg-panel" aria-label="Loading balances" />}
      {state === "error" && <p className="rounded-xl border border-line bg-panel p-4 text-sm text-hidden">{msg}</p>}
      {rows && rows.length === 0 && <p className="rounded-xl border border-line bg-panel p-4 text-mute">No SPL tokens found in this wallet.</p>}
      {rows && rows.length > 0 && (
        <section className="overflow-x-auto rounded-2xl border border-line bg-panel p-4">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-mute">
              <tr><th className="py-2">Token</th><th className="text-right">Your value</th><th className="text-right">Naive top-10</th><th className="text-right">Real top-10</th><th className="text-right">Hidden</th><th /></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.mint} className="border-t border-line">
                  <td className="py-2"><span className="font-semibold">{r.symbol}</span> <span className="text-xs text-mute">{r.name}</span></td>
                  <td className="num text-right">{r.valueUsd === null ? "unknown" : `$${r.valueUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })}`}</td>
                  <td className="num text-right">{r.naive === null ? "—" : `${r.naive.toFixed(1)}%`}</td>
                  <td className="num text-right text-ray">{r.real === null ? "—" : `${r.real.toFixed(1)}%`}</td>
                  <td className="num text-right text-hidden">{r.hidden === null ? "—" : `+${r.hidden.toFixed(1)} pts`}</td>
                  <td className="text-right"><Link href={`/t/${r.mint}`} className="text-xs underline hover:text-ray">{r.scanned ? "open" : "scan"}</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-mute">A dash means the token has not been scanned yet; scanning takes up to ~90 s.</p>
          <Attribution className="mt-2" />
        </section>
      )}
    </div>
  );
}
