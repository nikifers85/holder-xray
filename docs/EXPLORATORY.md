# Exploratory analysis plan — 2026-12-08 (~21:35 UTC)

**Written after the 1-day results were seen** (deaths at 1 day: Q1 34/50 against Q5 7/50, the opposite
direction to H1) and **before the 3-, 5- and 7-day outcomes exist** (3 days is due 2026-12-10 11:53 UTC).
Everything below is exploratory: it is published whatever it shows, marked "exploratory", and never
replaces or reinterprets the registered tests. H1, H2 and H3 are published as registered, even if they
fail, above this block and at the same size. No analysis is added after this commit.

## Population and outcomes

- The 250 cohort tokens with a baseline scan (control group excluded), as in the registered plan.
- Death at 7 days and 7-day return exactly as defined in docs/PREREG.md §3 and its dated changes.
- Tests at 7 days only. Counts at 1, 3 and 5 days are shown as descriptive tables, without tests.
- Every test is **two-sided** (the direction is not predicted). Two-sided p = min(1, 2 × the smaller of the
  two one-sided p-values) with the existing one-sided functions. α = 0.05. Holm correction across the 8
  tests below as one family; raw and Holm-adjusted p-values are both shown. Medians with 95 % bootstrap
  intervals (10,000 resamples, same seed as the registered plan).

## E1. Deaths at 7 days by decile of naive top-10

- `naive_top10` from the T0 exposure (pools, exchanges and programs excluded; engine-independent).
- Deciles: tokens sorted by `naive_top10`, ties broken by mint address; decile k = positions
  ⌊(k−1)·N/10⌋ … ⌊k·N/10⌋−1. Table: N, deaths/known, median naive top-10 per decile.
- Tests: (E1a) Spearman between `naive_top10` and death at 7 days (0/1); (E1b) Fisher exact, top decile vs
  bottom decile deaths.

## E2. Flag "uniform balances"

- Source: CoinGecko `top_holders` in the T0 daily snapshot (2026-12-07), no RPC.
- Person wallets: the snapshot's top-40 addresses that the token's baseline report does not classify as
  pool, exchange, program or burn, and that are not on the exchange seed list.
- Modal balance b*: the person balance b that maximises the number of person balances within ±1 % of b
  (|x − b| <= 0.01·b). Flag when that number is **>= 20**.
- Tests: (E2a) deaths at 7 days, flagged vs not, Fisher exact; (E2b) 7-day return, flagged vs not,
  Mann–Whitney U.

## E3. Share of top-40 wallets with no DEX buys

- Source: CoinGecko `top_holders` with `include_pnl_details` as stored in the baseline report. A person
  wallet has "no DEX buys" when CoinGecko returns no PnL record for it or a buy count of 0.
- Share = person wallets with no DEX buys / person wallets in the top 40.
- Terciles of the share (sorted, ties broken by mint address, same split rule as E1). Table: N,
  deaths/known, median share per tercile.
- Tests: (E3a) Spearman between the share and death at 7 days; (E3b) Fisher exact, top tercile vs bottom
  tercile deaths.

## E4. Survival of synthetic holder bases under engine v1.2

- Synthetic = one v1.2 entity holds >= 20 of the top-40 person wallets (exposure at T0, evidence <= T0).
- Survival at 7 days = not dead at 7 days.
- Tests: (E4a) deaths at 7 days, synthetic vs not, Fisher exact; (E4b) 7-day return, synthetic vs not,
  Mann–Whitney U.

## Publication

/report shows, from top to bottom: the registered tests (v1) and their v1.2 robustness column (rows H1–H3,
columns "registered engine (v1)" and "v1.2"), then this exploratory block with the 8 tests, their N,
raw and Holm p-values, and the descriptive tables. The code is `computeExploratory()` in
src/lib/analysis.ts, committed together with this file.
