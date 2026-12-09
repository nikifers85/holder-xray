// Turns video/out/raw.webm + timeline.json into video/out/holder-xray-demo.mp4 with burned-in
// English subtitles (ASS + ffmpeg `subtitles` filter), then checks the duration and saves 3 sample frames.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = join(ROOT, "video", "out");
const MAX_SECONDS = 170;
const tl = JSON.parse(readFileSync(join(OUT, "timeline.json"), "utf8"));

const trimStart = tl.scenes[0].start;
const total = Math.min(tl.scenes.at(-1).end - trimStart, MAX_SECONDS);
if (tl.scenes.at(-1).end - trimStart > MAX_SECONDS) console.warn(`recording ran ${(tl.scenes.at(-1).end - trimStart).toFixed(1)} s; cut at ${MAX_SECONDS} s`);

const ts = (s) => {
  s = Math.max(0, s);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return `${h}:${String(m).padStart(2, "0")}:${sec.toFixed(2).padStart(5, "0")}`;
};
const assText = (t) => t.replace(/\\/g, "\\\\").replace(/\{/g, "(").replace(/\}/g, ")").replace(/\n/g, "\\N");

const ass = [
  "[Script Info]",
  "ScriptType: v4.00+",
  "PlayResX: 1920",
  "PlayResY: 1080",
  "WrapStyle: 0",
  "ScaledBorderAndShadow: yes",
  "",
  "[V4+ Styles]",
  "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
  // BorderStyle 3 = opaque box behind the text (OutlineColour is the box colour).
  "Style: Default,Arial,46,&H00FFFFFF,&H00FFFFFF,&H40000000,&H00000000,0,0,0,0,100,100,0,0,3,12,0,2,180,180,64,1",
  "",
  "[Events]",
  "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  ...tl.subs
    .map((s) => ({ ...s, a: s.start - trimStart, b: Math.min(s.end - trimStart, total) }))
    .filter((s) => s.b > s.a)
    .map((s) => `Dialogue: 0,${ts(s.a)},${ts(s.b)},Default,,0,0,0,,${assText(s.text)}`),
  "",
].join("\n");
writeFileSync(join(OUT, "subs.ass"), ass);

// Plain .srt too, handy for uploading as a separate caption track.
const srtTs = (s) => ts(s).replace(/^(\d+):(\d\d):(\d\d)\.(\d\d)$/, (_, h, m, x, cs) => `${String(h).padStart(2, "0")}:${m}:${x},${cs}0`);
writeFileSync(join(OUT, "subs.srt"), tl.subs.map((s, i) => `${i + 1}\n${srtTs(s.start - trimStart)} --> ${srtTs(Math.min(s.end - trimStart, total))}\n${s.text}\n`).join("\n"));

const run = (cmd, args) => execFileSync(cmd, args, { cwd: OUT, stdio: ["ignore", "pipe", "inherit"] }).toString();
console.log(`encoding ${total.toFixed(1)} s from ${trimStart.toFixed(2)} s of raw.webm`);
run("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-ss", trimStart.toFixed(3), "-i", "raw.webm", "-t", total.toFixed(3),
  "-vf", "fps=30,scale=1920:1080:flags=lanczos,subtitles=subs.ass", "-an",
  "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "holder-xray-demo.mp4"]);

const dur = parseFloat(run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", "holder-xray-demo.mp4"]));
console.log(`holder-xray-demo.mp4: ${dur.toFixed(2)} s ${dur <= MAX_SECONDS ? "(OK)" : "(TOO LONG)"}`);

// Sample frames in the middle of a subtitle of the first, middle and last scenes.
mkdirSync(join(OUT, "frames"), { recursive: true });
const pick = ["hook", "study", "rigor"].map((id) => tl.subs.find((s) => s.scene === id)).filter(Boolean);
for (const s of pick) {
  const at = Math.min((s.start + s.end) / 2 - trimStart, dur - 0.1);
  run("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-ss", at.toFixed(2), "-i", "holder-xray-demo.mp4", "-frames:v", "1", join("frames", `frame-${s.scene}.png`)]);
  console.log(`frame ${join(OUT, "frames", `frame-${s.scene}.png`)} @ ${at.toFixed(1)} s: ${s.text}`);
}
if (dur > MAX_SECONDS) process.exit(1);
