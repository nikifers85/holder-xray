// Scene 5 wording variants (Addendum 13-dic §1.4): measures every sentence the final video can say in place of
// s5-d / s5-dx / s5-e / s5-g with the narration voice, and writes scripts/video/variant-durations.json. The base is
// the last final-variant rehearsal (video/out-dryrun: timeline.json + run.json): full video and cut for X without
// those sentences. tests/video-variants.test.ts sums every combination against the limits (177 s / 132 s).
//   node scripts/video/variants.mjs        (after VIDEO_DRY_RUN=1 npm run video on the final-variant copy)
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { h3BothText, h3DeathsText, h1Text, H1_KINDS, countText, medianSentence } from "./script.mjs";
import { spoken, fixPronunciations } from "./speak.mjs";
import { ffprobeDuration } from "./render.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..");
const DR = join(ROOT, "video", "out-dryrun");
const VENV = join(ROOT, "video", ".venv");
const py = join(VENV, process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
const VOICE = { voice: "af_heart", speed: 1.0, lang: "en-us" };

const tl = JSON.parse(readFileSync(join(DR, "timeline.json"), "utf8"));
const rj = JSON.parse(readFileSync(join(DR, "run.json"), "utf8"));
if (!rj.final || !rj.xCut) throw new Error("the last rehearsal is not the final variant (run.json: final, xCut)");
const segs = tl.scenes.find((s) => s.id === "s5").segs;
const d = (id) => segs.find((s) => s.id === id)?.dur ?? 0;
const dx = existsSync(join(DR, "voice", "s5-dx.wav")) ? ffprobeDuration(join(DR, "voice", "s5-dx.wav")) : d("s5-d");
// Addendum 14-dic §1.2: the median sentence is measured on its own with the published 7-day medians (H3 groups,
// /api/study/results 14-dic: synthetic −99.97 %, rest −51.3 %), so base.full leaves the rehearsal's s5-m out.
const MEDIAN = medianSentence({ syn: { ret: -0.9997 }, rest: { ret: -0.513 } });
const base = {
  full: +(rj.duration - d("s5-m") - d("s5-d") - d("s5-e") - d("s5-g")).toFixed(3),
  x: +(rj.xCut - dx - d("s5-e") - d("s5-g")).toFixed(3),
  from: rj.at, fullThen: rj.duration, xThen: rj.xCut,
  median: MEDIAN,
  note: "full = base.full + s5-m (median) + s5-d (both H3 tests) + s5-e + s5-g; x = base.x + s5-dx (H3a) + s5-e + s5-g",
};
const texts = [...new Set([
  MEDIAN,
  ...[true, false].flatMap((a) => [true, false].map((b) => h3BothText(a, b))),
  h3DeathsText(true), h3DeathsText(false),
  ...H1_KINDS.map(h1Text),
  ...[0, 1, 2, 3, 4, 5].map((k) => countText(k, 5)),
])];
const dir = join(DR, "variants");
mkdirSync(dir, { recursive: true });
const jobs = texts.map((text, i) => ({ id: `v${i}`, text, say: fixPronunciations(spoken(text, `v${i}`), undefined, `v${i}`), out: join(dir, `v${i}.wav`) }));
writeFileSync(join(dir, "segments.json"), JSON.stringify({ ...VOICE, segments: jobs }, null, 2));
execFileSync(py, ["-I", "-X", "utf8", join(HERE, "tts.py"), join(VENV, "models"), join(dir, "segments.json"), join(dir, "phonemes.txt")], { stdio: "inherit" });
const sentences = Object.fromEntries(jobs.map((j) => [j.text, +ffprobeDuration(j.out).toFixed(3)]));
writeFileSync(join(HERE, "variant-durations.json"), JSON.stringify({ base, sentences }, null, 2) + "\n");
for (const [t, s] of Object.entries(sentences)) console.log(s.toFixed(2).padStart(6), t);
console.log(`base: full ${base.full} s, x ${base.x} s`);
