# Voice overrides

Drop a recording here to replace the synthetic narration (Kokoro TTS) of the demo video. `npm run video`
picks it up, measures its length, and moves the cuts and subtitles to follow the real audio.

- `video/voice/<segment-id>.wav` replaces one sentence.
- `video/voice/<scene-id>.wav` (`s1` … `s8`) replaces a whole scene; its subtitles are spread over the
  recording in proportion to each sentence's length.

Any format ffmpeg reads works if it is named `.wav` (mono or stereo, any sample rate). Trim the silence at
both ends: the pipeline adds its own pauses (0.3 s between sentences, ~0.4–0.6 s around scenes). The whole
video must stay under 2:45 or the build stops.

Read the sentence from `video/out/voice/segments.json` (or `video/out/timeline.json`) after a run: the
figures in it are filled in from production at build time and change with the data. A recording that says
an older figure would no longer match the subtitles, so re-record a segment whenever its text changes.

## Segment ids

| Scene | Segments | Says |
|---|---|---|
| s1 Opening | `s1-a`, `s1-b` | the token at the scan (holders, top 10, valuation); what a checker calls it |
| s2 UBF entity | `s2-a`, `s2-b`, `s2-c` | who funded the wallets; first SOL timing, relays, one funder; no DEX buys |
| s3 What happened | `s3-a`, `s3-b` | the valuation later; "Wallets aren't people." |
| s4 Live demo | `s4-a` … `s4-e` | paste a token; how X-Ray works; entities and evidence; checker's top 10; X-Ray + Deep X-ray |
| s5 Study | `s5-a` … `s5-g` | a: "Is this rare?", cohort and pre-registration; b: synthetic count; c: no test results yet (from 14 Dec: the registered-tests summary); d: H3 deaths, synthetic vs rest; e: same split with engine v1.2 (exploratory); f: H1 deaths by tie-respecting groups; g: exploratory E1 by decile of naive top-10 |
| s6 Data sources | `s6-a`, `s6-b` | CoinGecko on-chain API; Solana RPC |
| s7 Rigor | `s7-a`, `s7-b` | hand audit of the merging links; failed signals never merge alone |
| s8 Close | `s8-a`, `s8-b`, `s8-c` | name; open source, live; "Wallets aren't people." |

A segment whose figure is unknown at build time is dropped (it never says a guessed number), so a scene can
have fewer segments than listed.
