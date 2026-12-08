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
