import Link from "next/link";
import { Search } from "@/components/Search";
import { Attribution } from "@/components/Attribution";
import { listReports, type ListedReport } from "@/lib/listing";
import { loadCohortFile } from "@/lib/study";
import { serialOperators } from "@/lib/operators";
import { entityMoves } from "@/lib/moves";

export const dynamic = "force-dynamic";

export default function Home() {
  const rows = listReports().sort((a, b) => b.hidden - a.hidden);
  const top = rows.filter((r) => r.hidden > 0).slice(0, 9);
  const linked = [...rows].filter((r) => r.linkedShare > 0).sort((a, b) => b.linkedShare - a.linkedShare || b.hidden - a.hidden).slice(0, 9);
  const updated = rows.length ? Math.max(...rows.map((r) => r.generatedAt)) : null;
  // Tickers repeat across tokens (copycats): show the mint so two "ACR" cards are distinguishable.
  const symCount = new Map<string, number>();
  for (const r of rows) symCount.set(r.symbol.toUpperCase(), (symCount.get(r.symbol.toUpperCase()) || 0) + 1);
  const cohort = loadCohortFile();
  const serial = serialOperators().slice(0, 6);
  const moves = entityMoves(0.1).slice(0, 6);
  return (
    <div className="space-y-14">
      <section className="scanlines rounded-3xl border border-line bg-panel px-6 py-14 sm:px-12">
        <p className="text-sm uppercase tracking-[0.2em] text-ray">Holder X-Ray</p>
        <h1 className="mt-3 text-4xl font-semibold leading-tight sm:text-6xl">
          Wallets aren&apos;t <span className="text-ray glow">people</span>.
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-mute">
          &ldquo;Top 10 holders own X%&rdquo; is the most quoted number about a token, and it counts wallets. One hand can
          spread its position across dozens of them. Holder X-Ray links those wallets with on-chain evidence and
          recomputes who really controls the supply.
        </p>
        <div className="mt-8 max-w-2xl">
          <Search autoFocus />
        </div>
        {rows.length > 0 && (
          <p className="mt-6 text-sm text-mute">
            {rows.length} tokens scanned so far · {rows.filter((r) => r.hidden > 0).length} with concentration the wallet view hides ·{" "}
            {rows.filter((r) => r.synthetic).length} with a synthetic holder base. Last scan {utc(updated)}.
          </p>
        )}
      </section>

      {linked.length > 0 && (
        <section>
          <div className="flex items-end justify-between">
            <h2 className="text-2xl font-semibold">Fewest independent holders</h2>
            <Attribution />
          </div>
          <p className="mt-1 text-sm text-mute">
            Ranked by linked wallet share: the share of the 40 largest person wallets that belong to a group linked by on-chain evidence. Linked means
            probable common control, not identity.
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {linked.map((r) => <TokenCard key={r.mint} r={r} dup={(symCount.get(r.symbol.toUpperCase()) || 0) > 1} />)}
          </div>
        </section>
      )}

      <section>
        <div className="flex items-end justify-between">
          <h2 className="text-2xl font-semibold">Most hidden concentration</h2>
          <Attribution />
        </div>
        <p className="mt-1 text-sm text-mute">
          Naive top-10 counts wallets. Real top-10 counts entities (linked wallets merged). The gap is a lower bound.
        </p>
        {top.length === 0 ? (
          <p className="mt-6 rounded-xl border border-line bg-panel p-6 text-mute">No scans with hidden concentration yet. Paste a mint above to run the first one.</p>
        ) : (
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {top.map((r) => <TokenCard key={r.mint} r={r} dup={(symCount.get(r.symbol.toUpperCase()) || 0) > 1} />)}
          </div>
        )}
      </section>

      {rows.length > 0 && (
        <section>
          <h2 className="text-2xl font-semibold">Entities on the move</h2>
          <p className="mt-1 text-sm text-mute">
            Linked entities whose summed balance changed by 10% or more since their scan, from a daily on-chain balance read of every member wallet.
          </p>
          {moves.length === 0 ? (
            <p className="mt-4 rounded-xl border border-line bg-panel p-4 text-sm text-mute">No entity has moved 10% or more since its scan.</p>
          ) : (
            <div className="mt-4 overflow-x-auto rounded-xl border border-line bg-panel p-4">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-mute"><tr><th className="py-1">Token</th><th>Entity</th><th className="text-right">Wallets</th><th className="text-right">Held at scan</th><th className="text-right">Change</th><th className="text-right">Read on</th></tr></thead>
                <tbody className="num">
                  {moves.map((m) => (
                    <tr key={`${m.mint}:${m.entityId}`} className="border-t border-line">
                      <td className="py-1.5 font-sans"><Link className="underline hover:text-ray" href={`/t/${m.mint}#entities`}>{m.symbol}</Link> <span className="text-xs text-mute">{m.mint.slice(0, 6)}…</span></td>
                      <td>{m.entityId}</td><td className="text-right">{m.wallets}</td><td className="text-right">{m.pctBefore.toFixed(2)}%</td>
                      <td className={`text-right ${m.change < 0 ? "text-warn" : "text-ray"}`}>{m.change > 0 ? "+" : ""}{(m.change * 100).toFixed(1)}%</td>
                      <td className="text-right text-xs text-mute">{m.day}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {serial.length > 0 && (
        <section>
          <h2 className="text-2xl font-semibold">Serial operators</h2>
          <p className="mt-1 text-sm text-mute">The same root funder or the same holder wallets behind linked entities in more than one token.</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {serial.map((o) => (
              <Link key={o.id} href={`/operator/${o.id}`} className="rounded-xl border border-line bg-panel p-4 hover:border-ray-dim">
                <p className="num text-sm">{o.id.slice(0, 6)}…{o.id.slice(-4)}</p>
                <p className="mt-2 text-lg"><span className="num text-hidden">{o.tokens}</span> tokens · <span className="num">{o.wallets}</span> wallets</p>
                <p className="mt-1 truncate text-xs text-mute">{[...new Set(o.entities.map((e) => e.symbol))].join(", ")}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-line bg-panel p-6">
        <h2 className="text-xl font-semibold">The study: who really owns Solana&apos;s launchpad tokens</h2>
        <p className="mt-2 text-sm text-mute">
          {cohort
            ? `A cohort of ${cohort.cohort.length} tokens launched in the last 30 days (plus ${cohort.control.length} established tokens as control) was frozen on ${cohort.t0.slice(0, 16).replace("T", " ")} UTC and is tracked daily.`
            : "A pre-registered cohort of recent Solana launchpad tokens, frozen and tracked daily."}{" "}
          <Link href="/report" className="text-ray underline">See the live report</Link>.
        </p>
      </section>
    </div>
  );
}

function utc(ms: number | null) {
  return ms ? new Date(ms).toISOString().slice(0, 16).replace("T", " ") + " UTC" : "unknown";
}

function TokenCard({ r, dup }: { r: ListedReport; dup: boolean }) {
  return (
    <Link href={`/t/${r.mint}`} className="rounded-xl border border-line bg-panel p-4 hover:border-ray-dim">
      <div className="flex items-baseline gap-2">
        <span className="font-semibold">{r.symbol}</span>
        <span className="truncate text-xs text-mute">{r.name}</span>
        {r.synthetic && <span className="ml-auto shrink-0 rounded border border-line px-1.5 text-[10px] uppercase tracking-wider text-hidden">synthetic</span>}
      </div>
      <p className={`num mt-0.5 text-[11px] ${dup ? "text-text/80" : "text-mute"}`}>
        {r.mint.slice(0, 6)}…{r.mint.slice(-4)}
      </p>
      <div className="mt-3 flex items-end gap-4 num">
        <div><div className="text-xs text-mute">naive</div><div className="text-lg">{r.naive.toFixed(1)}%</div></div>
        <div className="text-mute">→</div>
        <div><div className="text-xs text-mute">real</div><div className="text-lg text-ray">{r.real.toFixed(1)}%</div></div>
        <div className="ml-auto text-right"><div className="text-xs text-mute">linked</div><div className="text-lg text-hidden">{(r.linkedShare * 100).toFixed(0)}%</div></div>
      </div>
      <p className="mt-2 text-[11px] text-mute">Scanned {utc(r.generatedAt)} · hidden +{r.hidden.toFixed(1)} pts</p>
    </Link>
  );
}
