import { Attribution } from "@/components/Attribution";
import { getDb } from "@/lib/db";
import { loadCohortFile } from "@/lib/study";

export const dynamic = "force-dynamic";

export default function ReportPage() {
  const c = loadCohortFile();
  const d = getDb();
  const days = d.prepare("SELECT day, COUNT(*) AS n FROM snapshots WHERE mint NOT LIKE '%:entities' GROUP BY day ORDER BY day").all() as { day: string; n: number }[];
  const scanned = c ? [...c.cohort, ...c.control].filter((e) => d.prepare("SELECT 1 FROM reports WHERE mint = ?").get(e.mint)).length : 0;
  const byPad: Record<string, number> = {};
  for (const e of c?.cohort || []) byPad[e.launchpad] = (byPad[e.launchpad] || 0) + 1;
  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm uppercase tracking-[0.2em] text-ray">Study · December 2026</p>
        <h1 className="mt-2 text-4xl font-semibold">Who really owns Solana&apos;s launchpad tokens</h1>
        <p className="mt-3 max-w-3xl text-mute">
          A pre-registered study (hypotheses, metrics and tests committed before the data:{" "}
          <a className="underline" href="https://github.com/nikifers85/holder-xray/blob/main/docs/PREREG.md">PREREG.md</a>). Results appear here
          as the daily snapshots accumulate; the 7-day outcome needs 7 days after T0.
        </p>
      </header>
      {!c ? (
        <p className="rounded-xl border border-line bg-panel p-6 text-mute">The cohort has not been frozen yet.</p>
      ) : (
        <section className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-line bg-panel p-4"><p className="text-sm text-mute">Cohort frozen (T0)</p><p className="num text-xl">{c.t0.slice(0, 16).replace("T", " ")} UTC</p></div>
          <div className="rounded-xl border border-line bg-panel p-4"><p className="text-sm text-mute">Tokens</p><p className="num text-xl">{c.cohort.length} + {c.control.length} control</p></div>
          <div className="rounded-xl border border-line bg-panel p-4"><p className="text-sm text-mute">Baseline entity scans</p><p className="num text-xl">{scanned} / {c.cohort.length + c.control.length}</p></div>
          <div className="rounded-xl border border-line bg-panel p-4 sm:col-span-3">
            <p className="text-sm text-mute">Cohort by launchpad</p>
            <p className="num mt-1">{Object.entries(byPad).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(" · ")}</p>
            <p className="mt-3 text-sm text-mute">Daily snapshots: {days.map((x) => `${x.day} (${x.n})`).join(", ") || "none yet"}</p>
            <p className="mt-2 text-sm"><a className="underline" href="/api/study/cohort">Download the frozen cohort (JSON)</a></p>
          </div>
        </section>
      )}
      <Attribution />
    </div>
  );
}
