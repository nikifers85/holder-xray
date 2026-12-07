import Link from "next/link";
import { notFound } from "next/navigation";
import { Attribution } from "@/components/Attribution";
import { isSolanaAddress } from "@/lib/base58";
import { operatorByAddress } from "@/lib/operators";
import { short, solscanAcc } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return { title: `Operator ${id.slice(0, 4)}…${id.slice(-4)} — Holder X-Ray` };
}

export default async function OperatorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isSolanaAddress(id)) notFound();
  const op = operatorByAddress(id);
  if (!op) notFound();
  const utc = (ms: number) => new Date(ms).toISOString().slice(0, 16).replace("T", " ") + " UTC";
  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm uppercase tracking-[0.2em] text-ray">Operator</p>
        <h1 className="num mt-2 break-all text-2xl font-semibold">{op.id}</h1>
        <p className="mt-3 max-w-3xl text-mute">
          Multi-wallet entities in {op.tokens} {op.tokens === 1 ? "token" : "tokens"} ({op.wallets} holder wallets) that share a root funder or a holder
          wallet. This means probable common control by one operator, not an identity.
        </p>
        <p className="mt-2 flex flex-wrap gap-2 text-xs">
          <span className="text-mute">Root funders:</span>
          {op.addresses.map((a) => <a key={a} href={solscanAcc(a)} target="_blank" rel="noopener" className="num text-ray underline">{short(a)}</a>)}
        </p>
      </header>
      <section className="overflow-x-auto rounded-2xl border border-line bg-panel p-4">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-mute"><tr><th className="py-1">Token</th><th>Mint</th><th>Entity</th><th className="text-right">Wallets</th><th className="text-right">Supply</th><th className="text-right">Scanned</th></tr></thead>
          <tbody className="num">
            {op.entities.map((e) => (
              <tr key={`${e.mint}:${e.entityId}`} className="border-t border-line">
                <td className="py-1.5 font-sans"><Link href={`/t/${e.mint}#entities`} className="underline hover:text-ray">{e.symbol}</Link> <span className="text-xs text-mute">{e.name}</span></td>
                <td className="text-xs text-mute">{e.mint.slice(0, 6)}…{e.mint.slice(-4)}</td>
                <td>{e.entityId}</td>
                <td className="text-right">{e.wallets}</td>
                <td className="text-right">{e.pct.toFixed(2)}%</td>
                <td className="text-right text-xs text-mute">{utc(e.generatedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <Attribution />
    </div>
  );
}
