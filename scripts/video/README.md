# Demo video (template)

```
npm run video
```

Records the demo against production (`https://holder-xray.up.railway.app`, override with `VIDEO_BASE_URL`)
with Playwright (Chromium, 1280×720 at 1.5× → 1920×1080), burns in English subtitles with ffmpeg and writes
`video/out/holder-xray-demo.mp4` (≤ 170 s). Needs Playwright's Chromium and `ffmpeg`/`ffprobe` on PATH. No keys.

Re-run it any time: every figure in the subtitles is read at run time, so on 14 Dec the 7-day results appear
by themselves. Until a horizon is ready the subtitle says "7-day results: published 14 Dec" (date = T0 + 7 d).

## Files

| File | Role |
|---|---|
| `facts.mjs` | Reads the figures: `/api/study/results`, `/api/report/{mint}?view=baseline` (hero token and USOV), `/api/deep/{mint}` (GET only), and the precision table of `docs/AUDIT-v1.2.md`. Formatting helpers. |
| `scenes.mjs` | The script. One entry per scene: `seconds`, `steps` (`[offset, action]`, read-only browser actions) and `subs(facts)` (`[offset, duration, text]`, text built only from `facts`). Edit this to change order, timing or wording. |
| `cards.mjs` | HTML title cards (CoinGecko/Solana usage, rigor, closing line), written to `video/out/cards/` and opened as `file://`. |
| `record.mjs` | Loads the facts, records the scenes, scrapes the two /report figures the JSON does not expose (v1.2 headline count, exploratory E1 table), and writes `video/out/raw.webm`, `facts.json`, `timeline.json` (real scene start times + subtitle texts). |
| `build.mjs` | Builds `subs.ass` (+ `subs.srt`) from the timeline, encodes the mp4 with ffmpeg's `subtitles` filter, checks the duration with ffprobe and saves 3 sample frames in `video/out/frames/`. |

## Rules the recorder keeps

- Read-only: it navigates, scrolls, types a mint in the home search box and presses "Try an example wallet".
  It never clicks Rescan / Run Deep X-ray, and a request filter aborts any `POST /api/scan`, `POST /api/deep`
  or scan event stream. Tokens are only opened if their report is already cached (a cold mint would start a scan).
- About 5 JSON requests plus the page loads of one pass: well under the public limit of 30/min.
- `facts.json` in `video/out/` lists what was read and from where, for checking the subtitles.
