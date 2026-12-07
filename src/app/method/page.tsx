import { Attribution } from "@/components/Attribution";

export const metadata = { title: "Method — Holder X-Ray" };

export default function Method() {
  return (
    <article className="prose-invert max-w-3xl space-y-6 leading-relaxed">
      <h1 className="text-4xl font-semibold">Method</h1>
      <p className="text-mute">How Holder X-Ray turns a list of wallets into a list of entities, and what it cannot see.</p>
      <h2 className="text-2xl font-semibold">1. Who holds the token</h2>
      <p>The top 40 holders come from CoinGecko&apos;s on-chain top holders endpoint, with each wallet&apos;s average entry price and buy/sell counts. With a Solana RPC key we extend the list to the top 100 by reading every token account of the mint. Three balances are cross-checked against the chain on every scan.</p>
      <p>Pools, exchanges, programs (lockers, vesting, multisigs, bonding curves) and burn addresses are not people: they are classified from CoinGecko&apos;s pool list, a verified list of exchange wallets, and the program that owns each account. They are kept out of the float unless you switch them back on.</p>
      <h2 className="text-2xl font-semibold">2. Evidence that links wallets</h2>
      <ul className="list-disc space-y-2 pl-6">
        <li><b>S1 · Same first funder.</b> The first SOL a wallet ever received, and who paid for it. We follow relay wallets that forwarded the SOL within 10 minutes. Exchanges and programs never link anyone.</li>
        <li><b>S2 · Token transfers.</b> A holder sent the token to another holder, or several holders received it from the same wallet (not a pool, program or exchange).</li>
        <li><b>S3 · Launch bundle.</b> Several holders bought in the launch block or the next one.</li>
        <li><b>S4 · Co-movement.</b> Two holders traded in the same block and direction at least 3 times. Weak: drawn, never merges on its own.</li>
      </ul>
      <h2 className="text-2xl font-semibold">3. Confidence</h2>
      <p><b>High</b>: same funder with all fundings within 24 hours, or two independent signals on the same wallets. <b>Medium</b>: one strong signal (S1, S2 or S3). An entity is a connected group over high and medium links. An unknown funder is never guessed.</p>
      <h2 className="text-2xl font-semibold">4. The numbers</h2>
      <p><b>Naive top-10</b> adds the 10 largest wallets. <b>Real top-10</b> adds the 10 largest entities. <b>Hidden concentration</b> is the difference, always a lower bound. <b>Overhang</b> is the value held by holders at 3× or more over their average entry, divided by pool liquidity.</p>
      <h2 className="text-2xl font-semibold">5. Limits</h2>
      <p>Linked wallets mean probable common control, not identity. We only see the top holders; links through wallets we did not trace, off-chain coordination, or funding through exchanges are invisible. CoinGecko&apos;s top holders endpoint is in beta and can lag the chain by minutes.</p>
      <Attribution />
    </article>
  );
}
