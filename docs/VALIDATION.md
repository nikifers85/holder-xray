# Validation — Holder X-Ray (2026-12-09)

How we checked that the links are real. Three audits were run on the study cohort (250 launchpad tokens frozen
2026-12-07 10:53:55 UTC, plus 30 established tokens as a control), then 15 tokens were reviewed by hand for
this document. Nothing here is simulated: every figure comes from the stored scans (production database copies)
or the public API of the live app, and the scripts are in `scripts/audit/` and `scripts/v11/`.

## 1. The three audits

### 1.1 First baseline scans, 7 Dec (engine v1) — [AUDIT-2026-12-07.md](AUDIT-2026-12-07.md)

- 28 cohort tokens, read before any outcome existed. The v1 engine rebuilt from stored evidence reproduced the
  stored link groups for **28 of 28** tokens.
- 27 of 28 were pump.fun tokens whose top 40 person wallets held near-identical balances (in 16, at least 25
  wallets held *exactly* the same amount). 13 had one entity with ≥ 20 of the top-40 wallets.
- The roots of the large entities were distributor wallets (≥ 1,000 transactions within about a day) that funded
  each holder through its own disposable relay. Some roots funded several tokens (`5BKz…` 3 tokens, `9fv8…` 2).
- Corroboration check (features the engine does not use: fundings within 10 minutes, identical lamports,
  identical balances or token-arrival minute): estimated precision 0.97 on these 28 tokens.
- Full-cohort extension: direct funding by busy, long-lived wallets corroborated poorly (0.13). That weak spot led
  to v1.1.

### 1.2 Engine v1.1, 8 Dec — [AUDIT-v1.1.md](AUDIT-v1.1.md)

- **Kraken case.** An external review found that v1 treated the Kraken hot wallet `6LY1Jz…zkzF` (1,000
  transactions in 0.045 days) as a common funder when the funding reached it through relays: customers of one
  exchange became "one entity" in three tokens. v1.1 adds a service registry (22 labelled exchanges, 207
  high-volume services found by an on-chain rule) that never joins wallets, and limits direct-funding links to new
  wallets funded within 24 h. Synthetic bases 42 → 41 (ANTx dropped: its largest entity was joined through Kraken).
- **Manual sample, 30 random merging links per type** (seed 20261208):

  | Link type | Plausible | Precision (95% Wilson) |
  |---|---|---|
  | S1 through relays | 30/30 | 1.00 (0.89–1.00) |
  | S1 direct, new wallets, 24 h | 30/30 | 1.00 (0.89–1.00) |
  | S2 direct transfer | 21/30 | 0.70 (0.52–0.83) |
  | S2 common sender | 18/30 | 0.60 (0.42–0.75) |
  | S3 launch block | 2/30 | 0.07 (0.02–0.21) |

- **Sniper-bot case.** 28 of the 30 S3 links joined *multi-token sniper wallets* (`Fs9RN3…`, `Fn9n3f…`, `27HFmP…`,
  `3wySUK…`, `FURrDA…`) that buy the launch block of many tokens. Buying in the same block is not evidence of one
  owner. 14 such wallets (top 40 of ≥ 10 scanned tokens) are listed in the registry as multi-token traders.

### 1.3 Engine v1.2, 8 Dec, and the 9 Dec correction — [AUDIT-v1.2.md](AUDIT-v1.2.md)

- Rule: a signal merges wallets on its own only if its audited precision is ≥ 0.9 (S1 relays, S1 direct new
  wallets). S2 and S3 alone become weak links (drawn, never merged); S3 never counts for a multi-token trader.
- **Two-signal links without S1:** 52 links in 30 tokens; 30 sampled by hand (seed 20261209): **29/30 plausible,
  0.97 (0.83–0.99)**, so they keep merging. The one unsupported link (Solve) looks like two bots copying a strategy.
- Effect at T0: synthetic bases 41 → **30**; multi-wallet entities 199 → 122. The confirmatory study tests stay on
  the registered engine v1.
- **PRIZE and OZA case (control group).** PRIZE: 32 wallets hold 99% of the supply in round tranches, each funded
  with 0.3 SOL by `Hq4Wa3Kz…`, none with a DEX buy. OZA: wallets with exactly 9.00% each, funded by related wallets.
  Both look like issuer allocations. On 8 Dec their five funding wallets were entered in the registry with engine
  effect, which only cleaned the control group. **Withdrawn on 9 Dec**: a registry entry changes the result only with
  a public label and a stored source URL, or an objective on-chain rule. The five addresses are now visible notes
  ("issuer-like allocation pattern, inferred") with no effect. Control under v1.2: 1 synthetic base (PRIZE), shown
  as computed, with the manual review as the explanation. The cohort did not change (30). With every exchange label
  removed as a sensitivity check, v1.2 still finds 30 synthetic bases.

## 2. Hand review of 15 tokens (9 Dec)

Engine v1.2, baseline scans of the study (T0), facts from the live app's public API
(`scripts/audit/validation-facts.ts`). "Corroboration" lists facts the link rules do not use. Each verdict was
made by reading these facts; "plausible" means probable common control, not identity.

| # | Token (mint) | What X-Ray reports | Facts | Verdict |
|---|---|---|---|---|
| 1 | UBF `sinp3F…` | 39 of 39 top wallets, one entity (S1 relays) | All 39 funded 2026-11-09 15:33:31–15:34:46 UTC, one relay each from root `8cVofiBz…`, identical lamports, identical balances; the token sender of every wallet is its own SOL relay; 0 DEX buys. CoinGecko 2,022 holders, top 10 0.65% | Plausible. Collapsed after the scan (52 holders, liquidity under $1k) |
| 2 | UBF `6Yn92E…` | 40 of 40, one entity, 40.17% of supply | Funded 2026-11-09 18:30:56–18:30:57 from `8X2PEDG2…` through 40 relays; each wallet holds exactly 1.004%; tokens arrived in four identical transfers from 160 senders; 0 DEX buys | Plausible. Collapsed (37 holders) |
| 3 | USOV `FBZjKf…` | 39 of 39, one entity | Funded 2026-10-08 03:38:06–03:38:28 through relays of `4yUWeyXH…`; identical lamports and balances; 0 DEX buys | Plausible. Alive (liquidity $387k, 2,776 holders) |
| 4 | ABR `133GD7…` | 39 of 39, one entity | Funded 2026-11-09 17:22:05–17:23:12 through relays of `iF5Re76L…`; token sender = own relay for all 39 | Plausible; same root and minute as #6 |
| 5 | USAR `Qmj2Lz…` | 39 of 39, one entity | Funded 17:46:15–17:47:51 through relays of `BQWVycQJ…` (itself funded from an OKX hot wallet); 37 of 39 without DEX buys | Plausible: the operator withdrew from an exchange first, the exchange is not the link |
| 6 | ACR `ZsSX4c…` | 39 of 39, one entity | Same root `iF5Re76L…` and minute as #4 (17:22:05–17:22:59) | Plausible; one operator behind two tickers |
| 7 | NOAF `kvxDkE…` | 38 of 39, one entity | Relays of `5BKz3dwu…`, 2026-11-09 17:23:53–17:24:58, identical lamports; same root as USOV `rpr3…` and UBF `rYqw…` | Plausible. Collapsed (17 holders) |
| 8 | GOTF `ERyoqX…` | 30 of 39, one entity | Relays of `9fv8aZkm…`, 2026-11-10 09:43:45–09:44:50; 28 of 30 without DEX buys | Plausible; the other 9 wallets stay independent |
| 9 | WOFI `GWWSMC…` | 36 of 39, one entity, direct S1 | Funded directly by `6iTTuZem…` within one second (2025-01-12 14:31:24–25); different amounts; tokens from 18 senders | Plausible (same funder, same second, new wallets) |
| 10 | ANTx `XsYzw7…` | 2 linked wallets, not synthetic | v1 made it synthetic through the Kraken hot wallet; v1.1/v1.2 cut it. Remaining pair funded by one wallet 2 minutes apart | Correct after the Kraken fix |
| 11 | MINT `1PPQkx…` | 8 + 2 + 2 linked wallets, not synthetic | Under v1.1 one distributor's S2 common-sender links made it synthetic; that sender sent MINT to 26 holders, some funded by exchanges years ago (a distribution) | Correct to stop merging on S2 alone |
| 12 | QI `C4e4Z9…` | 4 + 3 + 2 linked wallets | Largest group funded directly by `23zMzpgo…` over ~2.5 h; the same operator appears in 5 tokens; in v1.1 S2 common sender made it synthetic | Plausible small entities; S2-only merge withdrawn per rule |
| 13 | PRIZE `9DPToU…` (control) | 23 of 39, one entity; synthetic | Funded by `Hq4Wa3Kz…` (0.3 SOL each) on 13 Feb and 18 Mar 2026; 99% of supply in round tranches; 0 DEX buys; registry note "issuer-like allocation pattern, inferred" | Linked correctly; probably the issuer's own allocation, shown as a note, not hidden |
| 14 | OZA `BNpRag…` (control) | 4 + 3 linked wallets, not synthetic under v1.2 | Wallets with exactly 9.00% each; funders carry the inferred issuer note | Plausible issuer allocation; small entities only |
| 15 | JUP `JUPyiw…` (control) | 0 linked of 14 person wallets | Top holders are exchanges, pools and programs (non-person) | Correct: no links on a large cap |

Summary: in the 10 tokens with a synthetic entity (#1–#9, #13), every entity shows at least two independent
corroborating facts (same minute, identical lamports or balances, token sent by the wallet's own relay, no DEX
buy). The three tokens where earlier engines over-merged (#10 Kraken, #11 and #12 S2-only) are handled by
v1.1/v1.2 as described. No link in this review rests on a fact we could not show.

## 3. What is not validated

- S4 (co-movement) has no manual audit; it never merges alone.
- Precision is measured on launchpad tokens of December 2026; other token types may behave differently.
- The registry of exchanges relies on public explorer labels (source URLs in `data/services.json`); 11 of the 21
  seed wallets also meet the on-chain hub rule.
