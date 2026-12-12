# Submission — Long Tail Hackathon (Superteam × CoinGecko API)

One section per field of the Superteam Earn form. Track: *Analytics, Data & Media*.

## Link to Your Submission

https://holder-xray.up.railway.app

(Study: https://holder-xray.up.railway.app/report · Method: https://holder-xray.up.railway.app/method)

## Tweet Link

https://x.com/rmendezz__/status/2130707379432153373

## Public GitHub repository

https://github.com/nikifers85/holder-xray (MIT)

## Demo video

https://youtu.be/Rt02R7FIMuw (preliminary cut with the 3-day results; replaced by the final cut on 14 Dec, after the
7-day results) <!-- VIDEO_URL -->

## Project name and one-line pitch

**Holder X-Ray: wallets aren't people.** Paste a Solana token and see how many of its 40 largest holder wallets are
really one entity, with on-chain evidence for every link, backed by a pre-registered study of 250 launchpad tokens.

## What role does Coingecko API play in your project?

CoinGecko API is the data layer: the app calls 14 endpoints, 12 of them on-chain.

- `top_holders` with per-wallet PnL gives the 40 largest holders (the maximum on Solana) and shows which of them have
  DEX buys on record.
- Wallet transfers and wallet trades show how each wallet got its tokens (a token sender shared by holders is a link
  signal) and how an entity exits after the scan (sold on a DEX or moved to other wallets).
- `trades/range` reads the launch window (wallets buying in the launch block).
- `megafilter` and the token `pools` endpoint defined the 250-token study cohort; `/coins/markets` and `/coins/{id}`
  picked the 30-token control group.
- Hourly OHLCV and daily snapshots of token data, token info and top holders give the price, liquidity, volume and
  holder numbers behind the 1, 3, 5 and 7-day outcomes. `holders_chart` draws each token page's holder history.
- Search finds a token by ticker (results sorted by 24 h volume, so copies sort below the real one), and wallet
  balances power /bags.

Every call is server-side, cached with a TTL per endpoint and counted against a call budget, and every screen
says "Data by Coingecko API".

## How does your project use Solana?

On-chain reads through Solana RPC.

- For every person wallet among the 40 largest holders we find the first transaction that funded it with SOL and
  who paid, following relay wallets (funded minutes before and forwarding at least 90%) up to two hops. A shared
  first funder is the main evidence that links wallets into one entity.
- Account reads (owner program, on-curve check) separate pools, programs, vaults and burn addresses from people.
  Address profiling (transaction rate, first activity) and a published service registry keep exchanges, bots and
  high-volume services from ever linking wallets.
- Every scan cross-checks three CoinGecko balances against the chain. On request, ranks 41–100 are read from the
  token's accounts on chain and traced too.
- Full holder lists from chain power Deep X-ray, a sampled estimate of how many smaller holders share a first funder.
- /bags connects any Wallet Standard wallet read-only (it reads the address; nothing is signed).

## Team members' X handles

@rmendezz__

## Any feedback on building with Coingecko API?

- `top_holders` with `include_pnl_details=true` is the most useful endpoint for this kind of tool: owner wallets
  (not token accounts; our balance checks against the chain matched), and average entry and buy/sell counts per
  holder. Two surprises: the maximum on Solana is 40 (`holders=100` returns 401), and `holders=max` returns only 10.
- Wallet transfers and wallet trades per token made the link signals and the exit classification possible without
  an indexer of our own. The 30-day window and the date format (ISO with seconds returns 400) took a few tries.
- `trades/range` reaches the launch block; paging `trades` from the present does not for an active token.
- Top-holder labels: only `LP` is reliable, and there are no exchange labels, so we keep our own registry.
  Exchange labels on `top_holders` would help every holder tool.
- `/key` (monthly credits and usage) made it easy to budget a long-running study.

## Anything Else?

- The study was pre-registered: cohort rules, metrics, hypotheses and tests were committed before any outcome data
  ([docs/PREREG.md](https://github.com/nikifers85/holder-xray/blob/main/docs/PREREG.md)); the cohort was frozen on
  7 Dec 2026 10:53:55 UTC with a 30-token control group, and the 7-day tests are published on 14 Dec whatever they show.
- Headline at T0: in 30 of 250 tokens, one entity controls 20 or more of the 40 largest holder wallets (product
  engine v1.2; the registered engine v1 finds 42). Link precision was audited by hand, 30 links per type; signals
  below 0.9 precision never merge wallets on their own.
- Links mean probable common control, not identity. Every link shows its evidence with Solscan links.
