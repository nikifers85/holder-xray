# Engine v1.2 — definition and audit (2026-12-08, ~21:00–21:40 UTC)

Defined on 2026-12-08 after the user's decision in the Addendum 8-dic (2). **When v1.2 was defined, the
1-day outcome table was already public on /report.** The rule comes only from the link-precision audit of
v1.1 (docs/AUDIT-v1.1.md); no outcome was used to choose it. v1.2 is the product engine and the last one:
no link rule changes until after the submission.

## Rule

A signal merges wallets on its own only if its audited precision is >= 0.9:

| Signal | Manual precision (v1.1 audit) | v1.2 |
|---|---|---|
| S1 through relays | 30/30 | merges |
| S1 direct, new wallets, 24 h | 30/30 | merges |
| S2 direct transfer | 21/30 | weak (drawn, never merges alone) |
| S2 common sender | 18/30 | weak |
| S3 launch block | 2/30 | weak; never counts for a multi-token trader |
| S4 co-movement | not audited | weak (as before) |

Two independent signals on the same wallets merge only if that kind of link audits at >= 0.9. S3 and S4
are not independent of each other (both are trades in the same block), so S3+S4 never merges.

## Audit of two-signal links without S1

All links of the 250 cohort tokens that merge through two signals while the two wallets are **not**
joined by a merging S1 link: **52 links in 30 tokens** (weak S1 + S2: 43; weak S1 + S4: 5; S2 + S4: 4).
30 sampled (seed 20261209, `scripts/v11/sample-v12.ts`, facts in `docs/audit-v1.2-sample.txt`), read by
hand with the criteria of AUDIT-v1.1 §4.2.

**Plausible: 29/30 = 0.97 (95 % Wilson 0.83–0.99). Two-signal links keep merging (`TWO_SIGNAL_MERGE = true`).**

Most of them are one holder wallet that funded another holder with SOL and also sent it the token (#1,
#6, #9, #11, #14–16, #19–21, #23, #29), or one funder of several new wallets that also sent them the
token (#3, #24, #25). Not supported: #22 (Solve: a common sender plus 9 same-block trades between two
busy trading wallets with different funders; could be two bots copying the same strategy).

## Effect (exposure at T0, `scripts/v11/compare12.ts`)

| | v1 | v1.1 | v1.2 |
|---|---|---|---|
| Synthetic bases, cohort (of 250) | 42 | 41 | **30** |
| Multi-wallet entities, cohort | 247 | 199 | **122** |
| Linked wallets, cohort | 2,183 | 2,012 | **1,392** |
| Median linked wallet share, cohort | 0.081 | 0.053 | **0** |
| Synthetic bases, control (of 30) | 2 | 2 | **1** |

Synthetic in v1.1 but not in v1.2 (11): ACR `GabY7V`, qrBTC `Zu623E`, CYCT `DPSzV4`, CBUCKS `6c4wWi`,
JOB `HieHSq`, QI `C4e4Z9`, Blip `AZ9LRJ`, LIFT `64tHAh`, ACR `BjUnrJ`, MINT `1PPQkx`, UBF `34LKKD`. Their
largest entity rested on S2 alone. This includes the five tokens of the operator `23zMzpgo…`: its wallets
are funded directly by several funders over days or months (S1 direct only partly applies) and each
token reached them from one distributor (S2 common sender). The manual sample judged links of that kind
plausible, but S2 common sender as a whole audits at 0.60, so under the rule it no longer merges. The
operator's S1 links still show as smaller entities.

Operators (exploratory, v1.2): 4 operators covering 15 tokens.

## Control group review (2026-12-08, ~21:45 UTC)

The 30 control tokens (established tokens, not tested) under v1 had 2 synthetic bases (OZA, PRIZE) and a
median linked share of 0.26. What the linked groups are (`exposureAsOf`, T0 evidence):

- **Unlabelled exchange wallets**: the same three roots (`F7RkX6Y1…`, `9cNE6KBg…`, `FWznbcNX…`) joined
  wallets of PUMP, JUP, RAY, ZBCN, USELESS and Fartcoin through a common token sender (S2 only). Gone in v1.2.
- **Issuer treasuries and allocations**, correctly linked but owned by the project: Wormhole (14 wallets of
  ~60.5M W, funded 0.01 SOL by `EcH12jxh…` on 19–20 Mar 2024), Seeker (10 wallets of 50.0M SKR, `7ECBkiSP…`,
  15 Jan 2026), DoubleZero (two sets of 4 wallets, round amounts), INF8 (tranches of 50M/20M/10M), Zebec
  (a 20% treasury wallet and its sub-wallets).
- **PRIZE** (`9DPToU…`): 32 wallets with 99% of the supply in round tranches (10%, 3%, 2%), each funded with
  0.3 SOL by `Hq4Wa3Kz…` on 13 Feb or 18 Mar 2026, no DEX buy. **OZA** (`BNpRag…`): wallets with exactly
  9.00% each funded by `GDtCDf2d…`, `AFdyMti4…`, `7qNMQYoE…`, and `4CuCCAgu…` that sent OZA to 47 top holders.
  Both are probable issuer allocations. As ordered (Addendum 8-dic (2) §5) these five addresses entered
  `data/services.json` as category `issuer`: holders funded through them are non-person, and they never link.

Effect: control synthetic bases v1.1 2 → 0, v1.2 1 → 0; cohort unchanged (v1.1 41, v1.2 30). Engine v1 and the
registered tests are unchanged. Because the registry is shared, the v1.1 control figures published earlier on
8 Dec (2 synthetic) now read 0.

### Correction, 2026-12-09 (Addendum 9-dic §1)

The `issuer` step above was wrong: it rested on inference and only cleaned the control group. It is withdrawn.
A registry entry now changes the engine only with a public label and a stored source URL, or an objective
on-chain criterion (program account, pool, high-volume rule). The five PRIZE/OZA addresses stay in
`data/services.json` as `category: "inferred"`, `effect: "annotation"`, label "issuer-like allocation
pattern, inferred": shown on the token page, no effect.

Review of the rest of the registry: 22 exchanges (public labels; `sourceUrl` now stored for each), 207
high-volume services (on-chain rule), 14 multi-token traders (objective rule). No other inferred entry, so
nothing else changes. Sensitivity check: with every exchange label removed, v1.2 still gives 30 synthetic
bases in the cohort (122 → 124 multi-wallet entities); only v1.1 would change (41 → 42, ANTx via Kraken).

Recomputed (`scripts/v11/compare12.ts`, copy of the production database, exposure at T0):

| | v1 | v1.1 | v1.2 |
|---|---|---|---|
| Synthetic bases, cohort (of 250) | 42 | 41 | 30 |
| Synthetic bases, control (of 30) | 2 (OZA, PRIZE) | 2 (OZA, PRIZE) | **1 (PRIZE)** |
| Multi-wallet entities, control | 68 | 38 | 18 |
| Median linked wallet share, control | 0.273 | 0.125 | 0 |

/report shows the control as the engine computes it, with the manual review as the explanation.
