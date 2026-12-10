# Pre-registration — "Who really owns Solana's launchpad tokens — December 2026"

Committed before the cohort is frozen and before any study result is computed. Changes after this commit
are listed at the bottom with their date and reason; nothing above that list is edited.

## 1. Cohort

- **T0**: the moment `scripts/freeze-cohort.ts` runs (recorded in `data/cohort.json`), no later than
  2026-12-08 23:59 UTC.
- **Universe**: CoinGecko `/onchain/pools/megafilter` on `solana`, pools created in the last 720 h,
  `reserve_in_usd >= 10,000`, `h24_volume_usd >= 10,000`, `tx_count_min = 200` (24 h). Thresholds were
  lowered from 25k/25k because the measured universe at 25k/25k was 133 plausible tokens (docs/RECON.md).
- **Exclusions (mechanical, decided now)**: pools whose liquidity exceeds 60 % of the token's FDV
  (implausible prices); base tokens that are SOL, wrapped SOL, USDC or USDT; tokens whose oldest CoinGecko
  pool is older than 30 days. One entry per mint (its deepest pool).
- **Size**: all tokens that pass (expected 250–300). If more than 300 pass, the 300 with the highest T0
  liquidity are kept. Fewer than 250 are accepted as is and reported.
- **Strata (launchpad)**: from the mint suffix and CoinGecko DEX ids: `pump.fun` (suffix `pump` or a
  `pump-fun` pool), `LetsBonk/LaunchLab`, `Bags`, `Meteora DBC`, `Moonshot`, `boop.fun`, `other`.
- **Control group**: the 30 largest Solana-native tokens by market cap in CoinGecko's
  `solana-ecosystem` category that have a Solana mint, excluding stablecoins, wrapped/bridged assets and
  liquid-staking tokens. Same daily data; reported separately, never pooled with the cohort.
- **No token leaves the cohort** after T0 (delisted or dead tokens stay, with their last known values).

## 2. Exposure: hidden concentration at T0

For each token, the Holder X-Ray engine (version in the commit of T0) on its top holders (CoinGecko
top 40, extended to top 100 from Solana RPC when the token has <= 50,000 holders):

- `naive_top10` = % of supply in the 10 largest *person* wallets (pools, exchanges, programs and burn
  addresses excluded).
- `real_top10` = % of supply in the 10 largest *entities* (linked wallets merged; links of high or medium
  confidence, rules in /method).
- `hidden_concentration` = `real_top10 − naive_top10` (percentage points, a lower bound).
- Only evidence dated at or before T0 is used (token transfers after T0 are ignored).

## 3. Outcomes

- `price` = CoinGecko token price in USD (token OHLCV hourly close nearest to the horizon; daily snapshot
  as fallback).
- `return_h` = price(T0 + h) / price(T0) − 1 for h = 1, 3, 5, 7 days. **Primary horizon: 7 days.**
- **Death at h** (any of): liquidity < 5,000 USD, 24 h volume < 1,000 USD, or price <= 10 % of the T0
  price. A token missing from CoinGecko at h counts as dead.

## 4. Hypotheses and tests

- **H1**: higher hidden concentration → lower median 7-day return and more deaths at 7 days.
  - Test 1 (primary): Spearman rank correlation between `hidden_concentration` and `return_7d`,
    one-sided (negative).
  - Test 2: death rate in the top vs bottom quintile of `hidden_concentration`, Fisher exact test,
    one-sided. Tokens with `hidden_concentration = 0` are a tie block; quintiles are formed on ranks with
    ties broken by `naive_top10`.
- **H2**: tokens where entities are selling in the first 48 h → lower return afterwards.
  - Flag: at least one multi-wallet entity (from the T0 scan) whose summed balance falls >= 10 % between T0
    and T0 + 48 h (balances read on chain for the entity's members).
  - Outcome: return from T0 + 48 h to T0 + 7 d. Test: Mann–Whitney U, flagged vs not flagged, one-sided.
- α = 0.05. Holm correction across the three tests above. Medians reported with 95 % bootstrap
  intervals (10,000 resamples, percentile method). Every table shows N.
- Descriptive (not tested): by launchpad, median hidden concentration and % of tokens with one entity
  holding >= 10 % of supply spread across >= 3 wallets.

## 5. Reporting commitments

- Results are published whatever they show, including no effect.
- The /report page shows the headline number, the per-launchpad table, the distribution, results at
  1/3/5/7 days by quintile with N, medians and bootstrap intervals, and limitations.
- Known limitations stated up front: survivorship (tokens alive at T0 only), a 7-day horizon, sample size,
  top-40/100 visibility (hidden concentration is a lower bound), CoinGecko top_holders is a beta index.

## Changes after registration

- **2026-12-07 ~10:15 UTC, before the cohort freeze and before any result.** (1) Study scans use
  CoinGecko's top 40 holders for every token (not top 100): the Solana RPC key is shared with other
  production services and a top-100 scan of ~330 tokens was estimated at ~530k RPC credits (measured top-40
  cost: ~500 credits/token, docs/RECON.md). (2) H2 balances "at T0" are the amounts in the T0 top_holders
  snapshot; members outside that list use the balance at their baseline scan. Daily on-chain balances of
  every entity member are recorded from the first daily run after the baseline scan. (3) Baseline scans run
  sequentially after T0 under a daily RPC credit cap, so some finish up to ~2 days after T0; evidence dated
  after T0 is still excluded from the exposure.
- **2026-12-07 ~10:50 UTC, before the cohort freeze and before any result** (after a dry run of the
  selection code that computed no outcome). Control group: symbols containing "USD" and coins whose
  CoinGecko categories mark them as LP tokens or yield-bearing are also excluded (index *membership* categories such as "GMCI Index" do not exclude) (the dry run admitted
  JLP, an LP basket, and PSTUSDC); the category list is read up to 300 coins deep to reach 30.
- **2026-12-07 ~11:30 UTC, after the freeze, before any outcome exists** (implementation details that the
  text above left open; no outcome data had been collected). (1) `price(T0)` is the CoinGecko hourly close
  nearest T0 (the T0 snapshot price if OHLCV has none); `price(T0+h)` is the hourly close within 2 h of
  T0+h, else the daily snapshot nearest T0+h. (2) Liquidity and 24 h volume for "death" come from the
  daily snapshot nearest T0+h (within 18 h). (3) H2's 48 h balances are read on chain at T0+48 h for the
  members of every multi-wallet entity of the exposure; an entity counts as selling only if all its
  members' balances are known; the 48 h → 7 d return uses hourly closes at both ends. (4) The baseline
  report of each token is pinned the first time it exists, so later user rescans never change the
  exposure; a user's top-100 report is not used (a top-40 baseline scan runs instead).

### 2026-12-07 ~12:00 UTC — after freeze, before any outcome data

Written after an external review of the first 22–28 baseline scans and before any outcome exists (the
first horizon, 1 day, is due 2026-12-08 11:53 UTC; no price after T0 has been read). **H1 and H2 and
their tests are unchanged**; everything below is added.

1. **Engine version.** The confirmatory tests use entity engine **v1**, the link rules at the T0 commit
   `4b3983a` (unchanged since `762d47a`). Any later change to the link rules gets a new version; its
   results are published separately as robustness, never in place of v1.
2. **Data-collection fix (not a rule change).** First-funding lookups requested transactions with
   `maxSupportedTransactionVersion: 0`; the RPC refuses wallets whose early history contains a version-1
   transaction (error "Transaction version (1) is not supported"). Those lookups are retried with the
   corrected request (version 1) and the wallet's first funding (a historical fact, dated before T0)
   replaces the error. Affected at the time of writing: 27 wallets in 6 of 28 scanned tokens (21 of them in one token).
3. **Stored evidence.** Each report now stores the raw facts the engine used (token transfers, launch-
   window trades, counterparty kinds). Reports scanned before this change get them from the local HTTP
   cache; for all 28 the v1 engine on the rebuilt facts reproduces the stored link groups exactly.
4. **Coverage and unknown exposure.** Coverage of a token = top-40 person wallets whose first SOL funder
   was found / top-40 person wallets. With coverage < 50 % the exposure is **unknown**, not 0. Every
   registered test is published twice: as registered (all scanned tokens) and restricted to tokens with
   coverage >= 50 %.
5. **Secondary exposure E2, "linked wallet share"**: share of top-40 person wallets that belong to an
   entity of >= 2 wallets (engine v1, evidence dated <= T0). **Flag "synthetic holder base"**: one entity
   holds >= 20 of the top-40 person wallets.
6. **H3 (secondary).** Tokens with the flag have (a) more deaths at 7 days (Fisher exact, one-sided) and
   (b) a lower 7-day return (Mann–Whitney U, one-sided) than tokens without it. H3 has its own Holm
   family of two tests, separate from H1–H2.
7. **Token families.** A token's footprint = its top-40 person wallets, plus the funder, relays and root
   of each wallet's first funding (dated <= T0), plus the first funder one hop above each root. Exchanges
   on the seed list, high-activity hubs (>= 1,000 signatures within 3 days) and program addresses never
   count. Two tokens are in the same family when their footprints share an address (connected
   components). This uses wallets and funding paths rather than only engine entities, because the
   review found tokens that share the same holder wallets while v1 links none of them. Mandatory
   robustness for H1–H3: (a) one observation per family (median of its tokens; a binary outcome counts
   as 1 when the family median is >= 0.5), and (b) a cluster bootstrap with families as clusters
   (2,000 resamples, 95 % percentile intervals) of Spearman's rho, the H2 median difference and the H3
   death-rate and median-return differences. The number of families and their sizes are published.
8. **Launchpad table.** Only strata with N >= 20 scanned tokens get statistics and an order; the rest
   are shown as "insufficient sample".
9. **Audit.** docs/AUDIT-2026-12-07.md documents the baseline scans (funders, relays, families, false
   negatives) without any post-T0 price data.

### 2026-12-08 ~13:40 UTC — engine v1.1 (robustness) and an H2 data-handling fix

Written after the 1-day horizon was collected (12:00 UTC). The 1-day prices were in the database and the
1-day table was shown on /report while this was written, but no price, return, death or H2 table was
opened; v1.1 was defined from funder and
wallet properties only. Details and audit: docs/AUDIT-v1.1.md.

1. **What v1.1 changes and why.** An external review found that v1 treated the Kraken hot wallet
   (`6LY1JzAF…`, 1,000 transactions in 0.045 days) as the common funder of unrelated holders, because v1
   keeps a hub as root when it is reached through relays. v1.1 adds a service registry
   (`data/services.json`: 22 exchange wallets and 207 high-volume services found by age, activity and
   fan-out across the scanned tokens); a registry address never joins wallets at any hop. S1 by direct
   funding merges only when the funder is not a service, every funded wallet was new (its first
   transaction is that funding or at most 1 hour before it) and the fundings fall within 24 h; otherwise
   the link is weak (drawn, not merged). S1 through relays is unchanged. Wallets in the top 40 of >= 10
   scanned tokens are labelled multi-token traders and never connect tokens.
2. **Confirmatory tests stay on v1.** H1, H2 and H3 and their Holm families are computed on v1 as
   registered. **H1–H3 are also published on v1.1, labelled robustness.** The v1 baselines at T0 are not
   changed; v1.1 results are computed from the same stored evidence, without new calls, and stamped
   "engine v1.1".
3. **Family robustness unchanged.** The registered family definition (7-dic, point 7) and its two
   robustness analyses stay as they are.
4. **Operators are exploratory.** Grouping tokens into "operators" (v1.1 synthetic bases that share a
   funder, relay, distributor or member wallet that is neither a service nor a multi-token trader) is
   descriptive and exploratory. It is not part of any test.
5. **H2 data handling (fix, not a rule change).** A member balance that could not be read at T0 + 48 h
   is **unknown**, never 0, and is re-read until T0 + 50 h. The flag is true when a fully known entity
   fell >= 10 %; false only when every entity is fully known and none fell; otherwise unknown (excluded
   from the H2 test, and the count of unknowns is published). This implements point (3) of the 11:30 UTC
   change ("an entity counts as selling only if all its members' balances are known"); a closed token
   account is a real 0. Tests: `tests/h2flag.test.ts`.

### 2026-12-08 ~21:40 UTC — engine v1.2 (robustness and product engine)

The whole truth about timing: v1.2 was defined on 2026-12-08 between about 21:00 and 21:40 UTC (the user decided the rule at about 13:50 UTC), **when the 1-day outcome
table was already published on /report** (deaths at 1 day, Q1 34/50 against Q5 7/50, opposite to H1). The
rule comes only from the link-precision audit of v1.1 (docs/AUDIT-v1.1.md): a signal merges wallets on its
own only if its audited precision is >= 0.9 (S1 through relays and S1 direct funding of new wallets within
24 h); S2 and S3 alone become weak links; S3 never counts for a wallet in the top 40 of >= 10 tokens; two
independent signals keep merging because their own audit gave 29/30 (docs/AUDIT-v1.2.md); S3+S4 never
merges. v1.2 is the product engine and is frozen until after the submission.

- Confirmatory tests (H1, H2, H3) stay on **v1**.
- **v1.1** (defined 8-dic ~12:00–13:40 UTC, after the 1-day horizon was collected; the 1-day table was
  already shown on /report from ~12:00 UTC, but it was not opened while v1.1 was written) and **v1.2**
  (defined 8-dic ~21:00–21:40 UTC, with the 1-day table public and known) are published as
  robustness, each with its date and what was known when it was defined.
- Family robustness and every threshold of the registered plan are unchanged.

### 2026-12-08 ~21:45 UTC — issuer allocation entries in the service registry

After the manual review of the control group (docs/AUDIT-v1.2.md, "Control group review"), five funding and
distribution wallets of PRIZE and OZA entered the registry as `issuer` (holders funded through them are
non-person). This changes control-group figures of v1.1 and v1.2 only (synthetic 2 → 0 and 1 → 0); no cohort
token changes. Engine v1 and the registered tests are not affected.

### 2026-12-09 ~08:00 UTC — correction: the issuer entries are withdrawn (annotation only)

The 2026-12-08 ~21:45 UTC change was a mistake. The five PRIZE/OZA addresses were labelled `issuer` by
inference, and the effect landed only on the control group: it cleaned the control by hand and was never
applied to the cohort. Registry rule from 2026-12-09: an address changes the engine result only if it has a
public label with a stored source URL, or meets an objective on-chain criterion (program account, pool,
high-volume rule). Anything inferred is a visible annotation ("issuer-like allocation pattern, inferred")
with no effect. The five entries are now annotations. The other entries were reviewed: 22 exchanges (public
labels, source URL stored; 11 of the 21 seed wallets also meet the hub rule), 207 high-volume services
(on-chain rule) and 14 multi-token traders (objective rule on the scanned tokens). No other inferred entry.

Effect (exposure at T0, recomputed from the stored evidence): control synthetic bases are back to v1.1 2
(OZA, PRIZE) and v1.2 1 (PRIZE). Cohort unchanged: v1 42, v1.1 41, v1.2 30. Engine v1, the registered tests
and the v1.2 link rules are unchanged.

Production URL from 2026-12-09 ~07:25 UTC: https://holder-xray.up.railway.app (the Railway domain was renamed from
web-production-233c3bc1.up.railway.app; same service, same data).


### 2026-12-10 06:55 UTC — clarifications before any 3-day outcome (ties in quantile groups; no per-hypothesis verdicts)

Known when writing: the 1-day outcomes (public on /report since 2026-12-08 ~11:53 UTC) and the 48 h H2
balances (read 2026-12-09 11:10 UTC). The 3-day outcomes did **not** exist yet (due 2026-12-10 ~11:53 UTC).
Nothing below changes a hypothesis, a metric, a threshold, a test or a Holm family.

1. **Ties in the H1 quintiles.** 115 of the 250 cohort tokens have `hidden_concentration = 0`. The H1 Fisher
   test was registered with rank quintiles and "ties broken by `naive_top10`" (§4, written before T0), so
   Q1, Q2 and part of Q3 are all zeros split by naive top-10: the 1-day split "Q1 34/50, Q2 19/50" says
   nothing about hidden concentration. **The registered test (H1b) is kept exactly as registered.** Added,
   labelled as a sensitivity analysis outside the Holm family: the same Fisher test with ties never split
   (bottom = values ≤ 20th percentile, today the 115 zeros; top = values > 80th percentile). The
   descriptive table on /report now groups tokens at the 20/40/60/80th percentiles without splitting ties
   (groups of different size, with their N); the old quintile split is shown below it with this reason.
   Spearman (H1a) already uses average ranks for ties (`ranks()` in src/lib/stats.ts; unit test added).
2. **No per-hypothesis verdict.** This document registers five tests and their Holm families but no rule
   that turns them into one verdict per hypothesis ("supported / not supported"). §4 calls the Spearman test
   "Test 1 (primary)", but gives no decision rule. The verdicts added to /report on 2026-12-09 (H1 decided by
   Spearman alone, H3 supported if either of its tests is) were not registered and are withdrawn: /report,
   the home page, the OG cards and the video give each of the five tests (H1a Spearman, H1b Fisher,
   H2 Mann–Whitney, H3a Fisher, H3b Mann–Whitney) with its Holm-adjusted p, and the summary states how many
   are significant at α = 0.05 and which.
