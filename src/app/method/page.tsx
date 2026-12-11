import { Attribution } from "@/components/Attribution";

export const metadata = { title: "Method — Holder X-Ray" };

export default function Method() {
  return (
    <article className="prose-invert max-w-3xl space-y-6 leading-relaxed">
      <h1 className="text-4xl font-semibold">Method</h1>
      <p className="text-mute">How Holder X-Ray turns a list of wallets into a list of entities, and what it cannot see.</p>
      <h2 className="text-2xl font-semibold">1. Who holds the token</h2>
      <p>The top 40 holders come from CoinGecko&apos;s on-chain top holders endpoint, with each wallet&apos;s average entry price and buy/sell counts. A scan reads the top 40, as the study does; on request, and only while enough of the day&apos;s RPC budget is left, ranks 41–100 are read from every token account of the mint and traced too. Three balances are cross-checked against the chain on every scan.</p>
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
      <h2 id="engine" className="text-2xl font-semibold">2b. Engines v1.1 and v1.2 (8 December)</h2>
      <p>
        Token pages, rankings, operators and the home page use <b>engine v1.2</b>, the last engine before the submission (no link rule changes after it).
        v1.2 is v1.1 plus one rule: <b>a signal merges wallets on its own only if its audited precision is 0.9 or more</b>. That keeps S1 (same first
        funder through relays, 30/30; one funder creating new wallets within 24 h, 30/30). S2 (direct transfer 21/30, common sender 18/30) and S3
        (launch-block buyers 2/30; never for a wallet that trades many tokens) alone become weak links, drawn on the map but never merged. Two
        independent signals on the same wallets still merge: their own audit gave 29/30. S3 and S4 are both same-block trading, so together they do not
        count as two signals. v1.2 was defined after the 1-day study table was public; it comes only from the link audit (
        <a className="underline" href="https://github.com/nikifers85/holder-xray/blob/main/docs/AUDIT-v1.2.md">AUDIT-v1.2.md</a>).
      </p>
      <p>
        The study&apos;s registered tests stay on v1; v1.1 and v1.2 results are published next to them as robustness. v1.1 was written after an external review found that v1 treated an exchange hot wallet (Kraken) as the common funder of
        unrelated holders, because v1 keeps a busy address as a link when the SOL reached the holders through relays. It was defined from funder and wallet
        properties only, without looking at any price or outcome. Changes:
      </p>
      <ul className="list-disc space-y-2 pl-6">
        <li>
          <b>Service registry.</b> An address in the registry never links wallets, at any step of the funding path, and a top-40 holder that is in the
          registry counts as non-person. See below.
        </li>
        <li>
          <b>S1 by direct funding</b> links wallets only when the funder is not a service, every funded wallet was <i>new</i> (its first transaction is
          that funding, or came at most one hour before it, which covers an account set up just before the SOL arrives) and the fundings fall within 24
          hours. Otherwise the link is <i>weak</i>: drawn on the map, never merged. <b>S1 through relays</b> is unchanged.
        </li>
        <li>
          <b>Multi-token traders.</b> A wallet in the top 40 of ten or more scanned tokens can be part of an entity inside one token but never connects
          tokens.
        </li>
      </ul>
      <h3 id="registry" className="text-xl font-semibold">Service registry</h3>
      <p>
        Built on 8 December from every funder, relay, root funder and the funder one step above it that appears in 3 or more scanned tokens or funds 20
        or more holder wallets (479 candidates). Labels: the 21 exchange wallets of the seed list plus the Kraken hot wallet (public Solscan tag): 22
        exchanges. CoinGecko&apos;s top-holder labels name no funder among the candidates, and the RPC provider&apos;s identity lookup is not available
        on our plan. A candidate is a <i>high-volume service</i> (207 addresses) when it has at least 1,000 transactions, its first transaction is at least
        30 days before the cohort was frozen, and it funds holders across 10 or more tokens or fewer than 2 holders per token on average. The thresholds
        come from the audit: the distributors behind wallet farms were 27–62 days old and funded about 40 wallets in 1–3 tokens; exchange-like addresses
        were months or years old and funded 1–2 holders in dozens of tokens. A long-lived distributor that funds many wallets in few tokens is not labelled.
        Rule (9 Dec): an entry changes the engine only if it has a public label with a stored source URL (the exchanges) or meets an objective on-chain
        criterion (program account, pool, the high-volume rule above). Anything inferred is a visible note with no effect: the five funding and
        distribution wallets of PRIZE and OZA (control group) carry <i>issuer-like allocation pattern, inferred</i>. On 8 Dec they had been given engine
        effect, which only cleaned the control group; that was withdrawn on 9 Dec.
        The registry is public: <a className="underline" href="https://github.com/nikifers85/holder-xray/blob/main/data/services.json">data/services.json</a>.
      </p>
      <h3 id="operators" className="text-xl font-semibold">Operators (exploratory)</h3>
      <p>
        An operator groups tokens whose synthetic holder bases share a funder, a relay wallet, a wallet that sent them the token, or a holder wallet,
        provided that address is neither in the service registry nor a multi-token trader. Each operator page lists the shared addresses, their role and
        the tokens they touch, with Solscan links. It is descriptive and not part of the pre-registered study.
      </p>
      <h3 id="since" className="text-xl font-semibold">Since this scan</h3>
      <p>
        For study tokens, the token page compares the scan with the latest daily snapshot (price, liquidity and holder count from CoinGecko, read once a
        day) and shows each entity&apos;s balance then and now (read on-chain once a day, or from CoinGecko&apos;s top holders). When an entity&apos;s wallets lose
        10% or more, a background job reads their CoinGecko wallet trades and transfers after the scan and splits the outflow: sold on a DEX (a recorded
        trade, or a transfer straight into one of the token&apos;s pools), moved between its own wallets, sent back to its own funders or relays, sent to
        other holders funded through the same funders or relays, sent to other wallets, or not explained by recorded trades and transfers. A transfer is
        never counted as a sale.
      </p>
      <h3 className="text-xl font-semibold">How tokens reached the linked wallets</h3>
      <p>
        For each entity the token page reports how many wallets have no DEX buys recorded in CoinGecko&apos;s wallet PnL, and how many received the token by
        transfer, from how many senders (CoinGecko wallet transfer history). In wallet farms the tokens often arrive by transfer from a different wallet
        each time, frequently the relay that funded that wallet with SOL. S2 needs a sender shared by two holders, so it does not fire there; S1 is what
        links them.
      </p>
      <h2 className="text-2xl font-semibold">3. Confidence</h2>
      <p><b>High</b>: same funder with all fundings within 24 hours, or two independent signals on the same wallets. <b>Medium</b>: one strong signal (S1, S2 or S3). An entity is a connected group over high and medium links. An unknown funder is never guessed.</p>
      <h2 className="text-2xl font-semibold">4. The numbers</h2>
      <p><b>Naive top-10</b> adds the 10 largest wallets. <b>Real top-10</b> adds the 10 largest entities. <b>Hidden concentration</b> is the difference, always a lower bound. <b>Overhang</b> is the value held by holders at 3× or more over their average entry, divided by pool liquidity.</p>
      <h2 id="definitions" className="text-2xl font-semibold">5. Coverage and the second axis</h2>
      <p>
        <b>Coverage</b> is the share of the top-40 person wallets whose first funder was found (including wallets funded by an exchange or service). A
        token with coverage below 50&nbsp;% is treated as unknown in the study. <b>Linked wallet share</b> is the share of the top-40 person wallets that
        belong to a multi-wallet entity. A <b>synthetic holder base</b> is a token where one entity holds 20 or more of the top-40 person wallets: the
        holder count looks wide, but much of it is one operator. On a token page the top-40 person wallets are split into: traced to a wallet funder;
        funder unknown; funded through an exchange or service (no link is possible); and non-person under the service registry.
      </p>
      <p>
        <b>Deep X-ray</b> goes past the top 40. It reads every holder of the token on chain (tokens with up to 20,000 holders), draws a fixed random sample
        of the smaller holders (60 wallets, same sample every time for a given token), traces each one&apos;s first SOL funder and estimates, with a 95&nbsp;%
        Wilson interval, the share of smaller holders that share a funder with the token&apos;s linked entities or with each other. It is an estimate, not a
        measurement, and it is not part of the study. It is computed in the background for the 30 largest synthetic holder bases and on request for others; a result is kept and shown with its date. On request it runs only while at least 3,000 of the day&apos;s RPC credits would be left for scans after it.
      </p>
      <h2 className="text-2xl font-semibold">6. Validation</h2>
      <p>
        Two methods, both without looking at any price after the cohort was frozen. <b>Corroboration check</b>: a linked wallet counts as corroborated when
        its entity shows at least 2 of 3 features the engine does not use (fundings within 10 minutes, mostly the same funding amount, mostly the same
        balance or the same token arrival window). It suits funding links and cannot judge S2 or S3. <b>Manual sample</b> (v1.1): 30 links per type drawn at
        random (fixed seed) from the 250 cohort tokens and read one by one; a link counts as plausible when a fact outside the signal supports it (same
        funding minute or amount, one wallet funded the other, the receiver had no SOL and only received tokens from the sender, identical amounts or
        trade counts).
      </p>
      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-mute"><tr><th className="p-2">Link type</th><th className="p-2 text-right">v1 corroborated</th><th className="p-2 text-right">v1.1 corroborated</th><th className="p-2 text-right">v1.1 manual sample</th></tr></thead>
          <tbody className="num">
            <tr className="border-t border-line"><td className="p-2 font-sans">S1 through relays</td><td className="p-2 text-right">0.95</td><td className="p-2 text-right">0.99</td><td className="p-2 text-right">30/30</td></tr>
            <tr className="border-t border-line"><td className="p-2 font-sans">S1 direct funding</td><td className="p-2 text-right">0.47</td><td className="p-2 text-right">0.60</td><td className="p-2 text-right">30/30</td></tr>
            <tr className="border-t border-line"><td className="p-2 font-sans">S2 direct transfer between holders</td><td className="p-2 text-right" rowSpan={2}>0.29</td><td className="p-2 text-right" rowSpan={2}>0.27</td><td className="p-2 text-right">21/30</td></tr>
            <tr className="border-t border-line"><td className="p-2 font-sans">S2 common sender</td><td className="p-2 text-right">18/30</td></tr>
            <tr className="border-t border-line"><td className="p-2 font-sans">S3 launch-block buyers</td><td className="p-2 text-right">0.03</td><td className="p-2 text-right">0.03</td><td className="p-2 text-right">2/30</td></tr>
          </tbody>
        </table>
      </div>
      <p>
        S3 is the weak spot: most launch-block links join sniper bots that buy the first block of many tokens, which is not evidence of one owner. S2-only
        and S3-only entities are therefore not used in the home rankings. Weighted by the number of links, the manual sample gives 0.84 for v1.1. Full
        audits: <a className="underline" href="https://github.com/nikifers85/holder-xray/blob/main/docs/AUDIT-2026-12-07.md">AUDIT-2026-12-07.md</a> (v1)
        and <a className="underline" href="https://github.com/nikifers85/holder-xray/blob/main/docs/AUDIT-v1.1.md">AUDIT-v1.1.md</a>. The first audit also
        found false negatives (funders created hours before, relay chains longer than 2 steps): a token with no link is not proof of independent holders.
      </p>
      <h2 className="text-2xl font-semibold">7. Limits</h2>
      <p>Linked wallets mean probable common control, not identity. We only see the top holders; links through wallets we did not trace, off-chain coordination, or funding through exchanges are invisible. CoinGecko&apos;s top holders endpoint is in beta and can lag the chain by minutes.</p>
      <Attribution />
    </article>
  );
}
