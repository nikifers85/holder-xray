# Demo video (v2.1)

```
npm run video
```

One command. It reads every figure from production (`https://holder-xray.up.railway.app`, override with
`VIDEO_BASE_URL`), captures the pages it shows, synthesises an English narration locally, and renders:

| Output | What |
|---|---|
| `video/out/holder-xray-demo.mp4` | 1920×1080, h264 + AAC narration, burned-in subtitles, ≤ 2:45 (the run fails if longer) |
| `video/out/teaser.mp4` | 1080×1080, scenes 1–3, no voice, big text |
| `docs/screens/reveal.gif` | scene 2 (entity map drawing spoke by spoke), 6–8 s, ≤ 5 MB |
| `video/out/frames/*.png` | 6 key frames |
| `video/out/thumbnail.png` | 1280×720, the full opening card (no subtitles) |
| `video/out/voice/phonemes.txt` | per segment: subtitle text, spoken text (numbers in words) and the phonemes actually synthesised |
| `video/out/subs.srt`, `timeline.json`, `facts.json` | caption track; real timings; every figure read and its source URL |

Needs Node, Python ≥ 3.10 (only to create the TTS venv), Playwright's Chromium, `ffmpeg`/`ffprobe` on PATH.
No keys, nothing paid. The first run creates `video/.venv` (gitignored) with `kokoro-onnx` and downloads the
Kokoro-82M ONNX model and voice pack (~350 MB) into `video/.venv/models`. A full run takes ~15 minutes, most
of it rendering frames.

## 14 December

Nothing to edit. `/api/study/results` marks the 7-day horizon ready at 11:53 UTC; after that a run switches
scene 5 from "1-day, preliminary / no test results yet" to the 7-day figures: the API's `registeredSummary`
sentence, a card with the five registered tests (H1a, H1b, H2, H3a, H3b) and their Holm-adjusted p from
`registered`, and the charts at 7 days. There is no per-hypothesis verdict anywhere. Charts: H3 (deaths with a
synthetic holder base vs the rest, registered engine v1, `horizons[].synthetic`) with the engine v1.2 split
beside it labelled exploratory (`exploratory.e4`); H1 by the tie-respecting groups (`horizons[].groups`, ties
never split); exploratory E1 by decile of naive top-10 (`exploratory.e1`). Any horizon in between (3 or 5 days) is shown as "N-day, preliminary". The live token of
scene 4 is re-chosen on every run.

## Files

| File | Role |
|---|---|
| `script.mjs` | **The script.** 8 scenes; per scene the narration (one sentence = one segment, text built only from facts, unknown figures drop the clause) and the visuals (which shot, which boxes to zoom on, which card). Also the teaser. |
| `facts.mjs` | GET-only reads, paced at one request per 2.3 s: `/api/study/results`, `/api/report/{mint}?view=baseline` (UBF and each live-token candidate), `/api/deep/{mint}`, the rendered `/report` (v1.2 synthetic count) and `/method` (audit precision). Picks scene 4's token: cohort rows with the registered synthetic flag, not dead at the latest ready horizon, still synthetic in the product engine, most liquidity in the newest CoinGecko snapshot. |
| `capture.mjs` | Playwright against production at 540 px wide, deviceScaleFactor 3: screenshots of the blocks the narration talks about plus their element boxes, the Holders table of the live token (at 1000 px, so every column fits; boxes per column), the EntityMap SVG, and the home search box being filled with the live mint and submitted. |
| `speak.mjs` | Spoken form of each sentence: every number in words (thousands, decimals "zero point six", percents, ordinals, money, ranges, "34 of 50", ids like H3a, v1.2). The run fails if a digit would reach the voice. Subtitles keep the digits. |
| `tts.py` | Kokoro-82M via `kokoro-onnx`, voice `af_heart`: phonemizes each spoken sentence, writes the phonemes to `video/out/voice/phonemes.txt`, synthesises from exactly those phonemes; one wav per segment in `video/out/voice/` (re-synthesised only when its phonemes change). |
| `stage.html`, `stage.js` | The compositor: draws frame *t* — camera moves and zooms over the screenshots (computed from element boxes), highlight box and cursor, the entity map redrawn spoke by spoke, animated full-screen cards in the site's colours and fonts (Space Grotesk and JetBrains Mono, vendored in `fonts/` under the SIL OFL 1.1; the render blocks all network access), subtitles over an opaque bottom band in web scenes, "Data by Coingecko API" on every frame, the "probable common control, not identity" strip in scenes 2 and 4. |
| `render.mjs` | Opens the stage in Chromium, screenshots every frame (30 fps) into ffmpeg, mixes the narration (loudness-normalised) and muxes the mp4. |
| `run.mjs` | The pipeline: TTS setup → facts → capture → narration → timeline from the measured audio (scene = its sentences + 0.3 s gaps + padding; subtitles per phrase, ≤ 2 lines) → renders. |

Voice overrides: see `video/voice/README.md`.

## Rules the pipeline keeps

- Read-only: GET only. The capture never clicks Rescan or Run Deep X-ray; a request filter aborts any
  non-GET request, `/api/scan*` and `/api/search` (typing in the search box must not query CoinGecko), plus
  Next.js link prefetches and the price-chart data, which the video does not need.
- ≤ 28 requests/min to production, counted over the whole run (static assets included): about 30 for the
  facts and 35 for the capture per run. The counts are printed at the end and saved in `video/out/run.json`.
- No figure is typed into the script; `facts.json` lists every value used and the URL it came from.

## Development switches

`VIDEO_ONLY=main` (skip teaser and GIF), `VIDEO_REUSE=1` (reuse `video/out/facts.json` and shots, no
requests), `VIDEO_PREVIEW=auto` or `VIDEO_PREVIEW=12.5,40` (write single frames to `video/out/preview/`
instead of rendering), `VIDEO_PYTHON` (python used to create the venv).

Optional outputs never stop a run: the cut for X (`x-cut.mp4`, at most 139 s, made again without scene 3b when
longer), the key frames, the thumbnail, the teaser, `docs/screens/reveal.gif` and the README screenshots
(`docs/screens/*.png` with `og-home.png`, real run only, `scripts/screens.mjs`). A failure is listed at the end
and in `run.json` under `warnings`. Rehearsal only (`VIDEO_DRY_RUN=1`): `VIDEO_FAIL_TEST=gif,teaser,screens`
forces those steps to fail, `VIDEO_TEST_EXTRA="…"` appends a sentence to scene 5.

## Licences of the narration

- Model weights: Kokoro-82M by hexgrad, Apache-2.0 (model card on Hugging Face, `license: apache-2.0`;
  trained only on permissive / non-copyrighted audio). `kokoro-v1.0.onnx` is the ONNX export of those weights
  by taylorchu/kokoro-onnx (MIT), republished in the kokoro-onnx `model-files-v1.0` release. Voice pack:
  `voices-v1.0.bin`, the style vectors of the Kokoro-82M voices (Apache-2.0 repository; the release names no
  separate licence); `af_heart` is the voice with the best grade (A) in Kokoro's VOICES.md.
- Runtime: `kokoro-onnx` 0.6.1, MIT; `onnxruntime`, MIT; `soundfile`, BSD-3-Clause. Phonemisation uses
  `phonemizer` (GPL-3.0) and espeak-ng (GPL-3.0, loaded by `espeakng-loader`, MIT). These run locally and are
  not redistributed; the GPL does not cover the generated audio.
