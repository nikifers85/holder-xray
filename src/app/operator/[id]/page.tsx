import Link from "next/link";
import { notFound } from "next/navigation";
import { isSolanaAddress } from "@/lib/base58";
import { operatorById } from "@/lib/operators";
import { Attribution } from "@/components/Attribution";
import { short, solscanAcc } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Operator — Holder X-Ray" };

const iso = (t: number | null) => (t ? new Date(t * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC" : "unknown");
const ROLE: Record<string, string> = { funder: "funder", relay: "relay wallet", distributor: "sent the token", member: "holder wallet" };

// Engine v1.1 operator (exploratory): tokens whose synthetic holder bases share an address that is neither a
// listed service nor a multi-token trader.
export default async function OperatorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isSolanaAddress(id)) notFound();
  const op = operatorById(id);
  if (!op) {
    return (
      <div className="max-w-2xl space-y-4">
        <p className="text-sm uppercase tracking-[0.2em] text-ray">Operator · engine v1.1</p>
        <h1 className="text-3xl font-semibold">No operator found</h1>
        <p className="text-mute">
          <span className="num">{short(id)}</span> does not join two or more synthetic holder bases under engine v1.1. Operators from the first engine
          were withdrawn on 2026-12-08: they joined tokens through exchange wallets and wallets that trade many tokens.
        </p>
        <Link href="/" className="text-ray underline">Back to the home page</Link>
      </div>
    );
  }
  const sym = new Map(op.tokens.map((t) => [t.mint, t.symbol]));
  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <p className="text-sm uppercase tracking-[0.2em] text-ray">Probable common operator · engine v1.1 · exploratory</p>
        <h1 className="text-3xl font-semibold">
          {op.tokens.length} tokens, {op.wallets} linked wallets
        </h1>
        <p className="max-w-3xl text-mute">
          Each of these tokens has a synthetic holder base (one entity holds 20 or more of its 40 largest person wallets). The bases share the
          addresses below. Exchanges, high-volume services in the service registry and wallets that sit in the top 40 of ten or more tokens are never
          used to join tokens. This is probable common control, not identity, and it is exploratory: not part of the pre-registered study.
        </p>
        <Attribution />
      </section>

      <section>
        <h2 className="text-xl font-semibold">Tokens</h2>
        <div className="mt-3 overflow-x-auto rounded-2xl border border-line">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wider text-mute">
              <tr><th className="p-3">Token</th><th className="p-3">Entity wallets</th><th className="p-3">Entity supply</th><th className="p-3">First SOL of the entity&apos;s wallets</th></tr>
            </thead>
            <tbody>
              {op.tokens.map((t) => (
                <tr key={t.mint} className="border-t border-line">
                  <td className="p-3"><Link href={`/t/${t.mint}#entities`} className="underline hover:text-ray">{t.symbol}</Link> <span className="num text-xs text-mute">{short(t.mint)}</span></td>
                  <td className="num p-3">{t.wallets}</td>
                  <td className="num p-3">{t.pct.toFixed(2)}%</td>
                  <td className="p-3 text-xs text-mute">{t.firstFunding === t.lastFunding ? iso(t.firstFunding) : `${iso(t.firstFunding)} – ${iso(t.lastFunding)}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="text-xl font-semibold">Shared addresses (the evidence)</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {op.shared.slice(0, 40).map((s) => (
            <li key={s.address} className="rounded-xl border border-line bg-panel px-4 py-2">
              <a href={solscanAcc(s.address)} target="_blank" rel="noopener" className="num underline hover:text-ray">{short(s.address)}</a>{" "}
              <span className="text-mute">{s.roles.map((r) => ROLE[r]).join(", ")} in {s.tokens.length} tokens:</span>{" "}
              {s.tokens.map((m) => sym.get(m)).join(", ")}
            </li>
          ))}
        </ul>
        {op.shared.length > 40 && <p className="mt-2 text-xs text-mute">+{op.shared.length - 40} more shared addresses.</p>}
      </section>
      <p className="text-sm"><Link href="/method#operators" className="text-ray underline">How operators are built</Link></p>
    </div>
  );
}
