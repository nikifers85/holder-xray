# Engine v1.1 — definition and re-audit (2026-12-08)

Written on 2026-12-08 between about 12:00 and 13:40 UTC from a copy of the production database taken at
11:40 UTC. Engine v1.1 was designed from funder and wallet properties only: no price, return, death or
other outcome table was read. The 1-day horizon ran at 12:00 UTC, so the 1-day prices were in the
production database and the 1-day table was on /report while v1.1 was designed; they were not opened.

## 1. Why

An external review on 2026-12-08 found that v1 treated the Kraken hot wallet
`6LY1JzAFVZsP2a2xKrtU6znQMQ5h4i7tocWdgrkZzkzF` as a common funder. Its profile (1,000 transactions in
0.045 days) is a hub, but v1 keeps a hub as root when the funding reached it **through relays**, so the
customers of one exchange became "one entity" in three tokens. The same review found serial
"operators" joined only through exchanges and through wallets that trade dozens of tokens. The full-cohort
audit (AUDIT-2026-12-07 §7) had already shown the weak spot: direct funding by busy, long-lived wallets
(precision 0.13 by the corroboration check).

## 2. What v1.1 changes (code: `src/lib/engine/v11.ts`; v1 code untouched)

1. **Service registry** (`data/services.json`, built by `scripts/v11/*.ts`).
   - Candidates: every funder, relay, root and root's funder seen in >= 3 of the 280 baseline scans or user
     scans, or funding >= 20 holder wallets: **479 addresses**.
   - Labels: 21 exchange wallets on the seed list (docs/RECON.md) + the Kraken hot wallet (public
     Solscan tag) = **22 exchanges**. CoinGecko's `top_holders` labels name no funders among the
     candidates. Helius identity (`/v1/wallet/{a}/identity`) and funded-by return **403**: the plan is the
     free plan, so no identity labels.
   - Heuristic service (**207 addresses**): >= 1,000 transactions in one page of history, first activity
     >= 30 days before T0, and global fan-out (>= 10 scanned tokens, or < 2 funded holders per token on
     average). Thresholds come from the audit categories: distributor roots of wallet farms are young
     (27–62 days) and fund ~37–40 wallets of 1–3 tokens; exchange-like hubs are 37–2,200 days old and fund
     1–2 holders in each of dozens of tokens.
   - Known false-negative risk: a long-lived distributor that funds many wallets in few tokens is not
     labelled (by design; it stays a candidate funder).
2. **A service never joins wallets, at any hop.** If any address on a wallet's funding path is in the
   registry, the wallet has no S1 link. An S2 common sender in the registry does not link. Holder wallets
   that are themselves in the registry are non-person (exchange / service).
3. **S1 by direct funding** merges only when (a) the funder is not a service, (b) the funded wallet was
   **new** and (c) the fundings fall within a 24 h window (greedy windows from the earliest funding;
   one funder with fundings on different days gives one entity per window). Otherwise the link is
   **weak**: drawn on the map, never merged.
   - "New" (stored in `data/v11/first-activity.json` for the 640 wallets concerned): the wallet's first
     transaction is its first SOL funding **or came at most 1 hour before it**. The 1-hour allowance was
     added after the first pass: farm wallets are often set up (an account created by the operator) shortly
     before the SOL arrives. Of 106 wallets whose first transaction was not the funding, 70 had it within
     1 hour (62 within 1–60 min), 6 within 1–24 h, 30 more than a day earlier. Result: 604 new, 36 not new,
     0 unknown. A wallet not in the file is "not known to be new" and gets weak links only.
4. **S1 through relays** is unchanged (relays still require a funder created <= 10 minutes before it
   forwarded >= 90 % of its first SOL), except for rule 2.
5. **Multi-token traders**: person wallets in the top 40 of >= 10 scanned tokens (**14 wallets**, e.g.
   `Fn9n3ftU…` and `Fs9RN3wA…` in 36 tokens, `27HFmP7c…` in 32). They can be part of an entity inside one
   token, never connect tokens (operator grouping ignores them).
6. **Operators (exploratory)**: tokens whose v1.1 synthetic bases share a funder, relay, distributor or
   member wallet that is neither a registry service nor a multi-token trader.

S2, S3 and S4 rules are otherwise unchanged.

## 3. Results on the 250 cohort tokens (exposure at T0, script `scripts/v11/precision.ts`)

| | v1 (registered) | v1.1 |
|---|---|---|
| Synthetic holder bases | 42 | 41 |
| Median linked wallet share | 0.081 | 0.053 |
| Linked wallets (entities >= 2) | 2,183 | 2,012 |

The only base that drops is **ANTx `XsYzw7…`** (25 → 14 wallets in its largest entity), whose top entity
was joined through the Kraken hot wallet. **WOFI `GWWSMC…`** stays synthetic (36 of 39 wallets: 3 wallets
fall outside the 24 h window or are weakly linked).

Links per signal (cohort, stored groups at scan time, `scripts/v11/compare.ts`; "wallets" counts
membership in a group, so a wallet linked by two signals counts twice):

| Signal | v1 groups / wallets | v1.1 groups / wallets |
|---|---|---|
| S1 merging | 220 / 1,619 | 90 / 1,317 |
| S1 weak (drawn only) | — | 117 / 241 |
| S2 | 379 / 1,168 | 367 / 1,144 |
| S3 | 24 / 68 | 24 / 68 |
| S4 (weak) | 297 / 594 | 293 / 586 |

## 4. Precision

### 4.1 Same corroboration check as AUDIT §6–7

Share of linked wallets whose entity shows >= 2 of 3 features the engine does not use (fundings within
10 minutes; >= 80 % same lamports; >= 80 % same balance or same 10-minute token arrival window):

| Entity type | v1 | v1.1 |
|---|---|---|
| S1 via relays | 852/894 = 0.95 | 836/843 = **0.99** |
| S1 direct | 178/375 = 0.47 | 175/290 = **0.60** |
| S2 only | 81/276 = 0.29 | 81/304 = 0.27 |
| S3 only | 2/60 = 0.03 | 2/66 = 0.03 |
| Several signals | 124/578 = 0.21 | 124/509 = 0.24 |
| All | 1,237/2,183 = 0.57 | 1,218/2,012 = 0.61 |

This check only looks at funding and balance features, so it cannot judge S2 and S3 (they rely on
other facts), and it fails real direct farms whose wallets were funded over hours with different
amounts. It is reported because it was the registered audit method.

### 4.2 Manual sample: 30 merging links per type

Sample: seed 20261208, uniform over merging links of the 250 cohort tokens (each non-first member of a
group is one link to the group's first member), script `scripts/v11/sample.ts`, facts in
`docs/audit-v1.1-sample.txt`. Each link was read by hand. A link counts as **plausible common control**
when at least one fact outside the signal supports it: fundings in the same minute or with the same
amount; one wallet funded the other; the receiver had no SOL history and got only tokens from the
sender; identical token amounts or arrival minute; matching trade counts. It counts as **not supported**
when the only common fact is the signal itself and the wallets look independent (different old funders,
different trading histories), or when one side is a multi-token trader or a distributor that sent the
token to many unrelated holders.

| Type | Links in cohort | Plausible / 30 | Precision | 95 % Wilson |
|---|---|---|---|---|
| S1 via relays | 810 | 30 | **1.00** | 0.89–1.00 |
| S1 direct (new wallets, 24 h) | 417 | 30 | **1.00** | 0.89–1.00 |
| S2 direct transfer between holders | 321 | 21 | 0.70 | 0.52–0.83 |
| S2 common sender | 450 | 18 | 0.60 | 0.42–0.75 |
| S3 launch-block buyers | 44 | 2 | **0.07** | 0.02–0.21 |
| **Weighted by links** | 2,042 | | **0.84** | |

Verdicts (numbers as in the sample file):

- S1 via relays: all 30 plausible (same hub, relays created within minutes, same lamports, same token
  amounts). 9 links join trading wallets funded with 100 SOL through relays of the same hub in the same
  minute as the farm wallets; counted plausible (same distributor, same minute).
- S1 direct: all 30 plausible. Weakest: #22 Roth (0.028 / 0.026 SOL 33 minutes apart, one small buy each).
- S2 direct, not supported: #1, #2, #3, #8, #11, #14, #17, #23, #24 (a transfer between wallets with
  different funders and independent trading; some may be gifts or OTC sales).
- S2 common sender, not supported: #6, #7, #17, #20, #22 (MINT: one sender distributed the token to 26
  holders, several of them funded by exchanges years ago: a distribution, not one owner); #10, #26, #18,
  #25 (MINT, old senders); #12 (MEME), #19 (FOLD), #24 (DELIA).
- S3, plausible only #13 (nSAI, same funder same minute) and #20 (Elonmas, same funder one minute
  apart). The other 28 join **multi-token sniper wallets** (`Fs9RN3…`, `Fn9n3f…`, `27HFmP…`,
  `3wySUK…`, `FURrDA…`) with each other or with a large launch buyer. These bots buy the launch block of
  many tokens; buying in the same block is not evidence of one owner.

**Target >= 0.9: met for S1 (both kinds), not met for S2 and S3.** Published as measured. S3 links
touch 66 wallets of the cohort and change no synthetic base. The obvious fix (no S3 link through a
multi-token trader) is **not** applied: it was found by this sample and would need its own version
(v1.2) and its own audit.

## 5. Synthetic bases v1 → v1.1

41 of 42 v1 bases remain. Dropped: ANTx `XsYzw7…` (largest entity joined through the Kraken hot wallet;
v1.1 keeps an entity of 14 wallets linked by S1 and S2). None added. Every token of the pump.fun family
named in the review (ACR, UBF, USFF, ABR, USOV, NOAF, USAR, GOTF, UOX, DOF, WOFI) that was synthetic in v1
is still synthetic in v1.1 (29 tokens); the tokens of the operator `23zMzpgo…` (qrBTC, QI, JOB, Blip,
CBUCKS) stay synthetic too: it funded their wallets directly, months earlier, as their first activity,
and each token reached them from one distributor wallet.
