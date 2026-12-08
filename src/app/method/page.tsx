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
      <p className="text-mute">These are the exact rules of engine v1 (the version used for the study, commit 4b3983a).</p>
      <ul className="list-disc space-y-2 pl-6">
        <li>
          <b>S1 · Same first funder.</b> For each of the top 40 person wallets we find the first transaction that gave it SOL and who sent it. If that
          funder is a <i>relay</i> we go one step further up, at most 2 times. A relay is a wallet whose own history starts at most 10 minutes before it
          funded the holder, that received its first SOL at most 10 minutes before, and forwarded at least 90&nbsp;% of it. Wallets that end at the same
          address after this are linked. If the funder is not found within the wallet&apos;s first 10 transactions, the wallet stays unlinked.
        </li>
        <li>
          <b>Fan-out rule.</b> An address with 1,000 transactions in less than 3 days is a <i>high-activity</i> address (an exchange hot wallet, a bot or
          a payment service). When it funded the holders <i>directly</i> it never links them. When the SOL reached each holder through its own fresh relay,
          the address is kept as a link: a public service does not create a new relay per customer. Exchanges, programs, pools and program-owned
          accounts never link anyone.
        </li>
        <li>
          <b>S2 · Token transfers.</b> A top-40 holder sent the token directly to another top-40 holder, or two or more top-40 holders received the token
          from the same sender, where the sender is an ordinary wallet or a one-shot pass-through wallet (5 transactions or fewer), never a pool,
          program, exchange or high-activity address. Transfers come from CoinGecko&apos;s wallet transfer history for each holder.
        </li>
        <li>
          <b>S3 · Launch bundle.</b> Two or more top-40 holders bought in the first block with a buy, or the block right after it. Trades come from
          CoinGecko&apos;s trades for the first two minutes after the token appeared on chain.
        </li>
        <li>
          <b>S4 · Co-movement.</b> Two holders traded in the same block and in the same direction at least 3 times. Blocks where more than 12 holders
          traded are ignored as market noise. Weak: drawn on the map, never merges wallets on its own.
        </li>
      </ul>
      <p>
        <b>Exchange list.</b> The 21 exchange wallets (Binance, Coinbase, Bybit, OKX, KuCoin, MEXC, Bitget, Crypto.com and others) are a seed list taken
        from public explorer tags, re-checked on chain on 7 December: 11 of 21 behave like a hub (1,000 transactions in under 3 days); the other 10 are
        slower exchange wallets that the hub rule alone would miss, which is why the list is needed on top of it. The check script and its output are in the
        repository (<a className="underline" href="https://github.com/nikifers85/holder-xray/blob/main/docs/RECON.md">RECON.md</a>).
      </p>
      <h2 className="text-2xl font-semibold">3. Confidence</h2>
      <p><b>High</b>: same funder with all fundings within 24 hours, or two independent signals on the same wallets. <b>Medium</b>: one strong signal (S1, S2 or S3). An entity is a connected group over high and medium links. An unknown funder is never guessed.</p>
      <h2 className="text-2xl font-semibold">4. The numbers</h2>
      <p><b>Naive top-10</b> adds the 10 largest wallets. <b>Real top-10</b> adds the 10 largest entities. <b>Hidden concentration</b> is the difference, always a lower bound. <b>Overhang</b> is the value held by holders at 3× or more over their average entry, divided by pool liquidity.</p>
      <h2 className="text-2xl font-semibold">5. Coverage and the second axis</h2>
      <p>
        <b>Coverage</b> is the share of the top-40 person wallets whose first funder was found (including wallets funded by an exchange or service). A
        token with coverage below 50&nbsp;% is treated as unknown in the study. <b>Linked wallet share</b> is the share of the top-40 person wallets that
        belong to a multi-wallet entity. A <b>synthetic holder base</b> is a token where one entity holds 20 or more of the top-40 person wallets: the
        holder count looks wide, but much of it is one operator.
      </p>
      <h2 className="text-2xl font-semibold">6. Validation</h2>
      <p>
        On 7 December we audited the first 28 study scans by hand, without looking at any price after the cohort was frozen (
        <a className="underline" href="https://github.com/nikifers85/holder-xray/blob/main/docs/AUDIT-2026-12-07.md">AUDIT-2026-12-07.md</a>). In those 28
        tokens about 97&nbsp;% of linked wallets were corroborated by features the engine does not use (same funding minute, same funding amount, same
        balance). Over the full cohort of 250 the check corroborates 78&nbsp;% of wallets linked by S1 alone: above 90&nbsp;% when the funding went
        through relay wallets, but only 13&nbsp;% when a busy, long-lived wallet funded the holders directly, the case most likely to produce false
        links. The precision of S2 and S3 links is not measured by this check. The audit also found false negatives: in 11 of 28 tokens wallets with identical balances and synchronized
        funding were not linked, mostly because their funders were created hours earlier (outside the 10-minute relay rule) or the relay chain was longer
        than 2 steps. A token with no link is therefore not proof of independent holders.
      </p>
      <h2 className="text-2xl font-semibold">7. Limits</h2>
      <p>Linked wallets mean probable common control, not identity. We only see the top holders; links through wallets we did not trace, off-chain coordination, or funding through exchanges are invisible. CoinGecko&apos;s top holders endpoint is in beta and can lag the chain by minutes.</p>
      <Attribution />
    </article>
  );
}
