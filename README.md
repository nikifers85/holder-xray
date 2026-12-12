# Holder X-Ray — wallets aren't people

**Live app:** https://holder-xray.up.railway.app · **Study:** https://holder-xray.up.railway.app/report ·
**Method:** https://holder-xray.up.railway.app/method · **Demo video:** https://youtu.be/Rt02R7FIMuw (preliminary cut with the 3-day results; replaced by the final cut on 14 Dec) <!-- VIDEO_URL --> · **X thread:** https://x.com/rmendezz__/status/2130707379432153373

![Holder X-Ray: what a checker sees vs what X-Ray sees](docs/screens/og-token-sinp3F.png)

The "% held by the top 10 holders" is the most quoted number about a token, and it can mislead: one owner can
spread a position across dozens of wallets. Holder X-Ray groups a Solana token's largest holder wallets into
**entities** using on-chain evidence (who funded each wallet with its first SOL, who sent it the token, who
bought in the launch block), shows the evidence for every link, and recomputes who really controls the supply.

Built for the Long Tail Hackathon (Superteam × CoinGecko API), track *Analytics, Data & Media*.

## The finding

A pre-registered study of 250 Solana launchpad tokens (cohort frozen 2026-12-07 10:53:55 UTC, plus 30
established tokens as a control):

- **In 30 of 250 tokens, one entity controls 20 or more of the 40 largest holder wallets** (engine v1.2,
  exposure at T0). We call that a *synthetic holder base*: the holder count overstates how many independent
  owners there are. Registered engine v1 finds 42; v1.1 finds 41 (see *Engine versions*).
- Example, `$UBF` (`sinp3F…Yjxpump`): a holder checker sees **2,022 holders and a top 10 of 0.6%** with a
  $283M FDV. X-Ray sees **39 of 39 top wallets: one entity**, each funded with its first SOL between
  15:33:31 and 15:34:46 UTC on 9 Nov 2026 (75 seconds) through a separate relay wallet; none bought on a DEX.
  37 hours after the scan (CoinGecko daily snapshot, 9 Dec 2026 00:09 UTC), the FDV was $1,532 and it had 52 holders.
- It happened again, with `$USOV` (`FBZjKf…Vtgppump`, also 39 of 39 top wallets in one entity). Scanned on
  7 Dec 2026 at an FDV of $98.9M. On 9 Dec this site's home page started showing it as *still live*
  (deploy `b4b2126`, 17:13 UTC), at the day's FDV of $141.6M; the 10 Dec snapshot had $173.1M. The 11 Dec snapshot
  (00:02 UTC) had **$2.51M, down 98% in two days**, and the 12 Dec snapshot (00:07 UTC) had **an FDV of $1,377 and
  115 holders**. The home page now lists every token the row has shown,
  with its valuation then and now (CoinGecko daily snapshots).
- Beyond the top 40 (*Deep X-ray*, a sample estimate, not part of the study): on `$USOV`
  (`FBZjKf…Vtgppump`), then still trading, a checker sees a top 10 of 0.8% with 2,716 holders; X-Ray sees 39 of 39 top
  wallets in one entity, and **an estimated 94–100% of 2,729 smaller holders share a first funder** (59 of 60
  sampled wallets traced, 95% interval; run on 9 Dec 2026). The token page shows the same line in
  "What X-Ray sees".
- Outcomes (price, deaths) at 1, 3, 5 and 7 days are collected automatically. The confirmatory tests of
  H1–H3 run at 7 days (14 Dec 2026) and are published on /report **whatever they show**, next to a
  separately labelled exploratory block ([docs/EXPLORATORY.md](docs/EXPLORATORY.md)).

Links mean *probable common control*, not identity. Every link shows its evidence and Solscan links.

## Screens

![The 39 largest $UBF holder wallets, linked by who funded them](docs/screens/reveal.gif)

| Token page (checker vs X-Ray) | Study |
|---|---|
| ![Token page](docs/screens/token-sinp3F-1440.png) | ![Study](docs/screens/report-1440.png) |

More screens (home, /bags, mobile at 390 px) are in [docs/screens](docs/screens).

## Run it locally (one command)

Requirements: Node 22.13 or newer (tested on 22, 24 and 26; Node 20 lacks the built-in `node:sqlite`) and a CoinGecko API key with the on-chain holder and wallet endpoints (Analyst plan or
higher). Nothing else is needed.

```bash
git clone https://github.com/nikifers85/holder-xray && cd holder-xray
cp .env.example .env        # then put your key in COINGECKO_API_KEY=
npm run local               # installs, builds and starts on http://localhost:3000
```

On a clean clone (tested 12 Dec 2026, Node 26) this takes about a minute: ~40 s for `npm install`, ~15 s to build.
npm may print an `allow-scripts` notice for esbuild: the app builds and runs without it (it was skipped in that test).

Open http://localhost:3000, paste any Solana token mint (or `/t/<mint>`) and the scan runs live (about
30–90 s). Data lives in SQLite under `./.data` (set `DATA_DIR` to move it).

- With only `COINGECKO_API_KEY`, the first-funder signal (S1) needs an RPC with Helius'
  `getTransactionsForAddress` and is shown as **not available**; the other signals, the market data, the
  holder chart and /bags work. Add `HELIUS_API_KEY` (a free Helius key is enough) to enable S1 and Deep X-ray.
- The study's background jobs (daily snapshots and baseline scans of the 280 study tokens) only run where
  `RUN_JOBS=1` is set, i.e. in production. A local clone never spends your key on the study: its database
  starts empty, so the home ranking and /report say so and link to the live study at
  [holder-xray.up.railway.app/report](https://holder-xray.up.railway.app/report). Scanning a token works the same.
- Tests: `npm test` (engine rules, statistics, H2 flag). Lint and types: `npm run lint`, `npm run typecheck`.

`.env.example`:

```
# Required: CoinGecko Pro API key (Analyst plan or higher). Never commit real values.
COINGECKO_API_KEY=
# Optional: Solana RPC with a key (Helius). Without it the app falls back to the public RPC
# and the "same first funder" signal (S1) is shown as "not available".
HELIUS_API_KEY=
# Optional: any other Solana RPC URL (used if HELIUS_API_KEY is empty)
SOLANA_RPC_URL=
# Optional: where the SQLite database lives (default ./.data)
DATA_DIR=
```

## How Coingecko API is used

Every call is made by the server with the key; the browser never sees it. Responses are cached in SQLite
with a TTL per endpoint and a call budget. Every screen, card and export shows "Data by Coingecko API".
The code calls 14 endpoints, 12 of them on-chain:

| Endpoint | What Holder X-Ray uses it for |
|---|---|
| `/onchain/networks/solana/tokens/{mint}/top_holders?holders=40&include_pnl_details=true` | The 40 largest holders with balances, labels and **per-wallet PnL** (buys, sells, average entry, realized and unrealized PnL): who actually bought on a DEX, an entity's cost basis and overhang, the "no DEX buys" flag |
| `/onchain/networks/solana/wallets/{wallet}/transfers?token={mint}` | **S2**: token transfers between top holders and common senders; how each wallet received the token; classifying an entity's exits (sold vs moved to other wallets) |
| `/onchain/networks/solana/wallets/{wallet}/trades?token={mint}` | **S4** co-movement (trades in the same block), entity behaviour, and DEX sells when classifying exits |
| `/onchain/wallets/{wallet}/balances` | **/bags**: the tokens in a connected or pasted wallet, ranked by hidden concentration |
| `/onchain/pools/megafilter` | **Study cohort**: the launchpad pools that defined the 250-token universe at T0 (rules in PREREG) |
| `/onchain/networks/solana/tokens/{mint}/ohlcv/{timeframe}` | Price at scan and at 1/3/5/7 days for study outcomes; the price panel |
| `/onchain/networks/solana/tokens/{mint}/holders_chart` | The holder-count panel next to price |
| `/onchain/networks/solana/tokens/{mint}` and `/info` | Price, FDV, liquidity, 24 h volume, holder count and CoinGecko's own top-10 figure ("what a checker sees") |
| `/onchain/networks/solana/tokens/{mint}/pools`, `/trades/range` | Pool addresses (separated from people), launchpad, and launch-block buyers for **S3** |
| `/onchain/search/pools` | The search box |
| `/coins/markets`, `/coins/{id}` | **Study control group**: the 30 established Solana tokens (market-cap order, their Solana contract address) |

## How Solana is used

On-chain reads through a Solana RPC (Helius free plan in production, ≤ 5 requests/s, daily credit cap):

- **First SOL funder of every top-holder wallet** (`getTransactionsForAddress`, ascending): the first
  transaction where the wallet's SOL balance goes from 0 to > 0, and who paid it. Cached forever.
- **Relays**: if the funder received its own first SOL ≤ 10 minutes earlier and forwarded ≥ 90 % of it, the
  trace follows it up to 2 hops to the real distributor.
- **Address profiles** (`getSignaturesForAddress`, `getAccountInfo`): programs, pools and high-volume hubs
  (≥ 1,000 transactions in under 3 days) are services, never people, and never join wallets.
- **Holder lists from chain** (`getProgramAccounts`, `getMultipleAccounts`): ranks 41–100 for on-demand scans,
  balance checks against CoinGecko, daily entity balances, and the full holder list for Deep X-ray.
- **/bags** connects any Wallet Standard Solana wallet (Phantom, Solflare, Backpack…) read-only: nothing is
  signed.

## Method

Signals (exact thresholds on [/method](https://holder-xray.up.railway.app/method)):

- **S1, same first funder**: wallets whose first SOL came from the same distributor (directly or through
  relays).
- **S2, token transfers**: one holder sent the token to another, or a common sender distributed it to both.
- **S3, launch block**: bought in the same block as the launch.
- **S4, co-movement**: traded in the same block repeatedly.

Wallets joined by merging links form an entity (connected components). Metrics: naive top 10 (wallets),
real top 10 (entities), hidden concentration (the gap, a lower bound), linked wallet share of the top-40
person wallets, synthetic holder base (one entity with ≥ 20 of them), overhang and cost basis from
CoinGecko PnL.

### Audited precision per signal

Manual audit of 30 random merging links per type over the 250 cohort tokens ([docs/AUDIT-v1.1.md](docs/AUDIT-v1.1.md),
[docs/AUDIT-v1.2.md](docs/AUDIT-v1.2.md); summary in [docs/VALIDATION.md](docs/VALIDATION.md)):

| Link type | Plausible | Precision (95% Wilson) | In engine v1.2 |
|---|---|---|---|
| S1 through relays | 30/30 | 1.00 (0.89–1.00) | merges |
| S1 direct, new wallets within 24 h | 30/30 | 1.00 (0.89–1.00) | merges |
| Two independent signals, no merging S1 | 29/30 | 0.97 (0.83–0.99) | merges |
| S2 direct transfer | 21/30 | 0.70 (0.52–0.83) | weak: drawn, never merges alone |
| S2 common sender | 18/30 | 0.60 (0.42–0.75) | weak |
| S3 launch block | 2/30 | 0.07 (0.02–0.21) | weak; never for multi-token traders |
| S4 co-movement | not audited | — | weak |

### Engine versions

| Version | Defined | What it is |
|---|---|---|
| **v1** (`4b3983a`) | before T0, 7 Dec | The registered engine. **Confirmatory tests use v1.** |
| v1.1 (`96d7a88`) | 8 Dec ~12:00–13:40 UTC | Service registry (exchanges, high-volume services), stricter direct S1, multi-token traders never connect tokens. Robustness. |
| **v1.2** (`41d41ae`) | 8 Dec ~21:00–21:40 UTC, with the 1-day table already public | Only links with audited precision ≥ 0.9 merge. **Product engine**, frozen until after the submission. Robustness for the study. |

All three are recomputed from the same stored evidence; /report shows them side by side, each with its
date and what was known when it was defined ([docs/PREREG.md](docs/PREREG.md) has every dated change,
including a correction on 9 Dec: an inferred registry entry never changes the result).

## Limitations

- Only the largest holders are analysed (top 40 from CoinGecko, as in the study; ranks 41–100 only when the visitor asks and the day's RPC budget allows), so every
  concentration figure is a lower bound. Deep X-ray estimates the rest from a random sample, with an interval.
- Links are evidence of probable common control, not identity. A shared exchange withdrawal, a payroll or an
  airdrop can look like one owner; exchanges and high-volume services are cut, but unlabelled ones can
  remain (the control group review on /report shows what its linked groups are).
- S2 and S3 alone are weak (precision 0.60–0.70 and 0.07); S4 is not audited.
- First-funder tracing needs a Helius-compatible RPC; without it S1 is "not available", never "no links".
  When the daily RPC budget runs out, the page says *funding trace paused* instead of showing no links.
- CoinGecko indexes on its own schedule: balances are cross-checked against RPC and a lag is flagged.
- Study: one cohort, one week, launchpad tokens only. Engine v1.1 and v1.2 were defined after the 1-day
  outcomes were collected; that is why the confirmatory tests stay on v1.

## Repository

- `src/lib/engine` — link rules and entities (v1, v1.1/v1.2 transform). `src/lib/scan.ts` — the scan.
- `src/lib/analysis.ts`, `src/lib/stats.ts` — study exposure, outcomes and tests.
- `docs/` — SPEC, PREREG (pre-registration and dated changes), EXPLORATORY, audits, VALIDATION, RECON.
- `data/` — frozen cohort, service registry (`services.json`), first-activity facts.

## How this was built

Built from scratch during the hackathon, from 7 December 2026, with [Claude Code](https://claude.com/claude-code)
(Anthropic's coding agent) working from a written specification (`docs/SPEC.md`) and a progress log
(`docs/PROGRESS.md`). MIT licence.

Author: [@rmendezz__ on X](https://x.com/rmendezz__).
