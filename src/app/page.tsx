import Link from "next/link";
import { Search } from "@/components/Search";
import { Attribution } from "@/components/Attribution";
import { listReports } from "@/lib/listing";
import { loadCohortFile } from "@/lib/study";

export const dynamic = "force-dynamic";

export default function Home() {
  const rows = listReports().sort((a, b) => b.hidden - a.hidden);
  const top = rows.filter((r) => r.hidden > 0).slice(0, 12);
  const cohort = loadCohortFile();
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
            {rows.length} tokens scanned so far · {rows.filter((r) => r.hidden > 0).length} with concentration the wallet view hides.
          </p>
        )}
      </section>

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
            {top.map((r) => (
              <Link key={r.mint} href={`/t/${r.mint}`} className="rounded-xl border border-line bg-panel p-4 hover:border-ray-dim">
                <div className="flex items-baseline gap-2">
                  <span className="font-semibold">{r.symbol}</span>
                  <span className="truncate text-xs text-mute">{r.name}</span>
                </div>
                <div className="mt-3 flex items-end gap-4 num">
                  <div><div className="text-xs text-mute">naive</div><div className="text-lg">{r.naive.toFixed(1)}%</div></div>
                  <div className="text-mute">→</div>
                  <div><div className="text-xs text-mute">real</div><div className="text-lg text-ray">{r.real.toFixed(1)}%</div></div>
                  <div className="ml-auto text-right"><div className="text-xs text-mute">hidden</div><div className="text-lg text-hidden">+{r.hidden.toFixed(1)}</div></div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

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
