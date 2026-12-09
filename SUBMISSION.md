# Submission — Long Tail Hackathon (Superteam × CoinGecko API)

- **Title:** Holder X-Ray — wallets aren't people
- **Track:** Analytics, Data & Media
- **App:** https://holder-xray.up.railway.app
- **Study:** https://holder-xray.up.railway.app/report
- **Repo:** https://github.com/nikifers85/holder-xray (MIT)
- **Demo video:** _link added on 14 Dec, after the 7-day results (regenerated with `npm run video`)_

## Description

Holder checkers count wallets. One owner can be forty wallets. Holder X-Ray groups a Solana token's largest
holders into entities using on-chain evidence: who funded each wallet with its first SOL (through relay wallets
if needed), who sent it the token, who bought in the launch block. Every link shows its evidence, and the token
page puts "what a holder checker sees" next to "what X-Ray sees" and "what happened after the scan".

Behind the tool is a pre-registered study of 250 Solana launchpad tokens, frozen on 7 Dec 2026 with a 30-token
control group: **in 30 of 250 tokens, one entity controls 20 or more of the 40 largest holder wallets** (engine
v1.2). Outcomes at 1–7 days are collected automatically, and the 7-day tests are published on 14 Dec whatever
they show. Link precision was audited by hand (S1 relays 30/30, S1 direct 30/30, two-signal links 29/30); signals
below 0.9 never merge wallets on their own.

CoinGecko's on-chain API drives the product: top holders with per-wallet PnL, wallet transfers and trades for
the link signals and exit classification, wallet balances for /bags, megafilter for the study cohort, OHLCV and
the holders chart for outcomes. Solana RPC supplies first-funder tracing and the full holder list for Deep X-ray.

## Post drafts for X

1. Every holder checker said $UBF was well distributed: 2,022 holders, top 10 at 0.6%, $283M FDV.
   On-chain, 39 of its 39 largest holder wallets got their first SOL within 75 seconds, each through its own relay
   from one wallet, and none bought on a DEX. Two days later: under $2,000 FDV, about 50 holders.
   Wallets aren't people → https://holder-xray.up.railway.app/t/sinp3FLUBfTbB95YbpErcaWMhseckaaP9Z2LYjxpump
   Built on @coingecko_api for @superteam's Long Tail Hackathon.

2. We froze 250 Solana launchpad tokens on 7 Dec and pre-registered the tests before any outcome existed.
   In 30 of them, one entity holds 20+ of the 40 largest holder wallets: the holder count overstates how many
   owners there are. 7-day results go up on 14 Dec, whatever they show.
   https://holder-xray.up.railway.app/report · data @coingecko_api · @superteam

3. How do you tell 40 wallets are one owner? Same first SOL funder (through disposable relays), same token sender,
   same minute. We audited every link type by hand: relay funding 30/30, two independent signals 29/30, launch-block
   buys 2/30 (sniper bots), so that one never merges wallets alone. Every link shows its evidence.
   https://holder-xray.up.railway.app/method · @coingecko_api @superteam
