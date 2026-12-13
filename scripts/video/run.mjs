// `npm run video`: facts → web capture → narration (Kokoro TTS or video/voice overrides) → timeline driven
// by the real audio lengths → frames → mp4 (+ teaser, GIF, key frames, .srt).
// Env: VIDEO_BASE_URL (default production), VIDEO_ONLY=main to skip teaser/GIF, VIDEO_SKIP_CAPTURE=1 to reuse
// video/out/shots, VIDEO_PYTHON (python used to create the TTS venv).
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, readFileSync, statSync, writeFileSync, createWriteStream, renameSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { loadFacts, DRY } from "./facts.mjs";
import { capture } from "./capture.mjs";
import { NOT_IN_X_CUT, scenes, teaser, thumbVisual, xOnly } from "./script.mjs";
import { spoken, fixPronunciations } from "./speak.mjs";
import { renderFrames, previewFrames, mixAudio, mux, ffprobeDuration } from "./render.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..");
const OUT = join(ROOT, "video", DRY ? "out-dryrun" : "out"); // rehearsal output never lands in video/out
const VOICE_OVERRIDES = join(ROOT, "video", "voice");
const VENV = join(ROOT, "video", ".venv");
const MODELS = join(VENV, "models");
const MAX_SECONDS = 177; // 2:57 (Addendum 13-dic §1.4; was 175, 11-dic §1.5)
const VOICE = { voice: "af_heart", speed: 1.0, lang: "en-us" };
const GAP = 0.3; // between sentences of a scene
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: ["ignore", "inherit", "inherit"], ...opts });

// ---------- 1. TTS environment (project-local venv, created once) ----------
const venvPython = join(VENV, process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
const MODEL_FILES = {
  "kokoro-v1.0.onnx": "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx",
  "voices-v1.0.bin": "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin",
};
async function ensureTts() {
  if (!existsSync(venvPython)) {
    log("setting up the TTS venv in video/.venv (Kokoro-82M via kokoro-onnx)");
    run(process.env.VIDEO_PYTHON || (process.platform === "win32" ? "python" : "python3"), ["-m", "venv", VENV]);
    run(venvPython, ["-m", "pip", "install", "-q", "kokoro-onnx==0.6.1", "soundfile"]);
  }
  mkdirSync(MODELS, { recursive: true });
  for (const [name, url] of Object.entries(MODEL_FILES)) {
    const f = join(MODELS, name);
    if (existsSync(f) && statSync(f).size > 1e6) continue;
    log(`downloading ${name}`);
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
    await pipeline(Readable.fromWeb(r.body), createWriteStream(f + ".part"));
    renameSync(f + ".part", f);
  }
}

// What the TTS says (speak.mjs): every figure in words, never a digit (it throws otherwise). The subtitle
// keeps the digits.

// ---------- subtitles: one sentence → chunks of ≤ 84 characters (≤ 2 lines at 46 px) ----------
function chunks(text, max = 84) {
  if (text.length <= max) return [text];
  const n = Math.ceil(text.length / max);
  const target = text.length / n;
  // Prefer breaks after punctuation near the ideal position, else a space.
  const cands = [];
  for (let i = 1; i < text.length - 1; i++) {
    // never break after "a", "the", "of", "to" (Addendum 11-dic (b) §B.3)
    if (text[i] === " " && !/\b(a|an|the|of|to)$/i.test(text.slice(0, i))) cands.push({ i, w: /[,:;]$/.test(text.slice(0, i)) ? 0 : 1 });
  }
  let best = null;
  for (const c of cands) {
    const score = Math.abs(c.i - target) + c.w * 14;
    if (c.i <= max && text.length - c.i > 8 && (!best || score < best.score)) best = { ...c, score };
  }
  if (!best) return [text];
  return [text.slice(0, best.i).trim(), ...chunks(text.slice(best.i).trim(), max)];
}

function subsFor(segs) {
  // segs: [{ text, start, dur }] → [{ start, end, text }], time split by characters.
  const out = [];
  for (const s of segs) {
    const parts = chunks(s.text);
    const total = parts.reduce((a, p) => a + p.length, 0);
    let t = s.start;
    parts.forEach((p, i) => {
      const d = (s.dur * p.length) / total;
      out.push({ start: t, end: i === parts.length - 1 ? s.start + s.dur + GAP * 0.9 : t + d, text: p });
      t += d;
    });
  }
  return out;
}

function teaserData() {
  let u = 0;
  const tv = [], caps = [], notes = [];
  for (const part of teaser(facts)) {
    const v = { ...part.visual };
    if (part.visual.shot) { v.shot = shots[part.visual.shot]; if (!v.shot) continue; notes.push({ start: u, end: u + part.dur }); }
    v.start = u; v.end = u + part.dur;
    tv.push(v);
    for (const [a, b, text] of part.captions) if (text) caps.push({ start: u + a, end: u + b, text });
    u += part.dur;
  }
  return { data: { dryRun: !!facts.dryRun, mode: "square", W: 1080, H: 1080, top: 80, safe: { x0: 40, y0: 100, x1: 1040, y1: 1000 - 260 }, duration: u, visuals: tv, subs: [], notes, captions: caps } };
}

// ---------- main ----------
mkdirSync(join(OUT, "voice"), { recursive: true });
await ensureTts();

log("reading facts from production");
// VIDEO_REUSE=1 (development only) reuses video/out/facts.json and video/out/shots without touching production.
const reuse = process.env.VIDEO_REUSE && existsSync(join(OUT, "facts.json"));
const facts = reuse ? JSON.parse(readFileSync(join(OUT, "facts.json"), "utf8")) : await loadFacts();
if (reuse) { facts.requests = []; log("reusing video/out/facts.json"); }
else writeFileSync(join(OUT, "facts.json"), JSON.stringify(facts, null, 2));
log(`  hero ${facts.hero.symbol}, live ${facts.live?.symbol ?? "none"} (${facts.live?.mint ?? "-"}), latest horizon ${facts.study.latestH} d, final ${facts.study.final}, ${facts.requests.length} requests`);

let shotsInfo;
if ((process.env.VIDEO_SKIP_CAPTURE || reuse) && existsSync(join(OUT, "shots", "shots.json"))) {
  shotsInfo = JSON.parse(readFileSync(join(OUT, "shots", "shots.json"), "utf8"));
  shotsInfo.requests = [];
  log("reusing video/out/shots");
} else {
  shotsInfo = await capture({ base: facts.base, out: OUT, hero: facts.hero.mint, live: facts.live?.mint ?? null, case2: null /* scene 3b is the chart only (11-dic (c) §1.2) */, recent: facts.requests.map((r) => Date.parse(r.at)) });
}
const shots = shotsInfo.shots;

// Narration: per scene, per sentence. Overrides: video/voice/<segment-id>.wav or video/voice/<scene-id>.wav.
const plan = scenes.map((sc) => ({ sc, segs: sc.narration(facts).map((s) => ({ ...s })) })).filter((p) => p.segs.length);
// Rehearsal only (11-dic (d) §1): VIDEO_TEST_EXTRA appends a sentence to scene 5, to test a longer final text.
if (DRY && process.env.VIDEO_TEST_EXTRA) plan.find((p) => p.sc.id === "s5")?.segs.push({ id: "s5-x", text: process.env.VIDEO_TEST_EXTRA }); // a scene without data says nothing and is left out
const ttsJobs = [];
for (const { sc, segs } of plan) {
  const sceneOverride = join(VOICE_OVERRIDES, `${sc.id}.wav`);
  if (existsSync(sceneOverride)) { sc.override = sceneOverride; continue; }
  for (const s of segs) {
    const own = join(VOICE_OVERRIDES, `${s.id}.wav`);
    s.file = existsSync(own) ? own : join(OUT, "voice", `${s.id}.wav`);
    s.human = existsSync(own);
    if (!s.human) ttsJobs.push({ id: s.id, text: s.text, say: fixPronunciations(spoken(s.text, s.id), s.pron, s.id), out: s.file });
  }
}
// Sentences said only in the cut for X (13-dic §1.2), each in place of one of the full video's sentences.
const xSegs = xOnly(facts).filter((x) => plan.some((p) => !p.sc.override && p.segs.some((s) => s.id === x.replaces)));
for (const x of xSegs) {
  const own = join(VOICE_OVERRIDES, `${x.id}.wav`);
  x.file = existsSync(own) ? own : join(OUT, "voice", `${x.id}.wav`);
  if (!existsSync(own)) ttsJobs.push({ id: x.id, text: x.text, say: fixPronunciations(spoken(x.text, x.id), x.pron, x.id), out: x.file });
}
writeFileSync(join(OUT, "voice", "segments.json"), JSON.stringify({ ...VOICE, segments: ttsJobs }, null, 2));
log(`narration: ${ttsJobs.length} TTS segments (${VOICE.voice}), ${plan.filter((p) => p.sc.override).length} scene overrides`);
if (ttsJobs.length) run(venvPython, ["-I", "-X", "utf8", join(HERE, "tts.py"), MODELS, join(OUT, "voice", "segments.json"), join(OUT, "voice", "phonemes.txt")]);

// Timeline driven by the measured audio.
let t = 0;
const clips = [], subs = [], notes = [], visuals = [], sceneTimes = [];
for (const { sc, segs } of plan) {
  const start = t;
  t += sc.lead ?? 0.35;
  if (sc.override) {
    const dur = ffprobeDuration(sc.override);
    clips.push({ file: sc.override, start: t });
    const chars = segs.reduce((a, s) => a + s.text.length, 0);
    let u = t;
    for (const s of segs) { s.start = u; s.dur = (dur * s.text.length) / chars; u += s.dur; }
    t += dur;
  } else {
    segs.forEach((s, i) => {
      s.dur = ffprobeDuration(s.file);
      s.start = t;
      clips.push({ file: s.file, start: t });
      t += s.dur + (i < segs.length - 1 ? GAP : 0);
    });
  }
  t += sc.tail ?? 0.55;
  sceneTimes.push({ id: sc.id, name: sc.name, start, end: t, segs: segs.map((s) => ({ id: s.id, start: s.start, dur: s.dur, text: s.text, voice: sc.override ? "scene override" : s.human ? "human" : VOICE.voice })) });
  subs.push(...subsFor(segs));
  if (sc.note) notes.push({ start, end: t });
  for (const v of sc.visuals(facts)) {
    if (v.shot) {
      if (!shots[v.shot]) { log(`  visual ${v.type} of ${sc.id} dropped: shot ${v.shot} missing`); continue; }
      v.shotId = v.shot;
      v.shot = shots[v.shot];
    }
    const seg = segs[v.at] ?? segs.at(-1);
    v.start = v.at === 0 && !v.frac ? start : seg.start - 0.15 + (v.frac ?? 0) * seg.dur;
    v.scene = sc.id;
    visuals.push(v);
  }
}
const duration = t;
visuals.sort((a, b) => a.start - b.start);
visuals.forEach((v, i) => {
  v.end = visuals[i + 1]?.start ?? duration;
  // marks: [segId, word] → seconds from the visual's start (where that word is spoken, by characters)
  if (v.marks) {
    const m = {};
    for (const [k, spec] of Object.entries(v.marks)) {
      if (typeof spec === "number") { m[k] = spec; continue; }
      const seg = plan.flatMap((p) => p.segs).find((s) => s.id === spec[0]);
      if (!seg || seg.start === undefined) continue;
      const pos = spec[1] ? Math.max(0, seg.text.indexOf(spec[1])) : 0;
      m[k] = seg.start + (seg.dur * pos) / seg.text.length - v.start;
    }
    v.marks = m;
  }
});
const timeline = { duration, scenes: sceneTimes, visuals: visuals.map(({ shot, ...v }) => ({ ...v, shot: undefined })), subs };
writeFileSync(join(OUT, "timeline.json"), JSON.stringify(timeline, null, 2));
log(`timeline: ${duration.toFixed(1)} s, ${visuals.length} visuals, ${subs.length} subtitle cues`);
for (const s of sceneTimes) log(`  ${s.id} ${s.name}: ${s.start.toFixed(1)}–${s.end.toFixed(1)} s`);
if (duration > MAX_SECONDS) {
  console.error(`\nFAIL: the narration makes the video ${duration.toFixed(1)} s long, over the ${MAX_SECONDS} s limit. Shorten the script or record faster overrides.`);
  process.exit(1);
}

// .srt for upload as a caption track
const srtTs = (s) => { const ms = Math.round(s * 1000); const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, x = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")},${String(ms % 1000).padStart(3, "0")}`; };
writeFileSync(join(OUT, "subs.srt"), subs.map((s, i) => `${i + 1}\n${srtTs(s.start)} --> ${srtTs(s.end)}\n${s.text}\n`).join("\n"));

// ---------- render the demo ----------
const main = { dryRun: !!facts.dryRun, mode: "main", W: 1920, H: 1080, top: 92, safe: { x0: 80, y0: 100, x1: 1840, y1: 1080 - 92 - 210 }, duration, visuals, subs, notes, captions: [] };
if (process.env.VIDEO_PREVIEW_TEASER) {
  const { data } = teaserData();
  await previewFrames({ out: OUT, data, times: process.env.VIDEO_PREVIEW_TEASER.split(",").map(Number), dir: join(OUT, "preview-teaser") });
  process.exit(0);
}
if (process.env.VIDEO_PREVIEW) {
  const times = process.env.VIDEO_PREVIEW === "auto" ? visuals.flatMap((v) => [v.start + 0.5, (v.start + v.end) / 2, v.end - 0.3]) : process.env.VIDEO_PREVIEW.split(",").map(Number);
  await previewFrames({ out: OUT, data: main, times, dir: join(OUT, "preview") });
  log(`preview frames in ${join(OUT, "preview")}`);
  process.exit(0);
}
log("rendering the demo video");
await renderFrames({ out: OUT, data: main, file: join(OUT, "video-only.mp4") });
log("mixing narration");
mixAudio({ clips, duration, file: join(OUT, "narration.wav") });
mux({ video: join(OUT, "video-only.mp4"), audio: join(OUT, "narration.wav"), file: join(OUT, "holder-xray-demo.mp4") });
const finalDur = ffprobeDuration(join(OUT, "holder-xray-demo.mp4"));
log(`holder-xray-demo.mp4: ${finalDur.toFixed(2)} s ${finalDur <= MAX_SECONDS + 0.5 ? "(OK)" : "(TOO LONG)"}`);

// Optional outputs (Addendum 11-dic (d) §1): none of them may stop the run. A failure is collected and reported at
// the end; the full video, run.json and every other output are still written.
const warnings = [];
// Rehearsal only: VIDEO_FAIL_TEST=gif,teaser,screens forces those optional steps to fail (before they write anything).
const failTest = (name) => DRY && (process.env.VIDEO_FAIL_TEST || "").split(",").includes(name);
async function optional(name, fn) {
  try {
    await fn();
  } catch (e) {
    warnings.push(`${name}: ${(e && e.message ? e.message : String(e)).split("\n")[0]}`);
    log(`WARNING ${name} failed: ${e && e.message ? e.message.split("\n")[0] : e}`);
  }
}

// Cut for X (11-dic (c) §1.6, (d) §1; 12-dic (d) §1): scenes 1–5 and the close, without scenes 6 and 7 and without
// the sentences in NOT_IN_X_CUT. X without Premium takes 2:20;
// limit 139 s. Over it, the cut is made again without scene 3b; still over it, a warning.
const X_MAX = Number(process.env.VIDEO_X_MAX || 139);
let xCutDur = null; // written to run.json (the base of scripts/video/variants.mjs)
await optional("x-cut", async () => {
  const sc = (id) => sceneTimes.find((x) => x.id === id);
  const s6 = sc("s6"), s8 = sc("s8"), s3b = sc("s3b");
  if (!s6 || !s8) throw new Error("scenes 6 or 8 missing");
  // 13-dic §1.2: a sentence said only in the cut replaces a full-video sentence. Its window (from that sentence's start
  // to 0.15 s before the next one, where the next visual comes in) is rendered again as a clip: the same visuals at the
  // same moment, the cut's own subtitle and voice. Each clip is input 1, 2, … of the cut.
  const xclips = [];
  for (const x of xSegs) {
    const scn = sceneTimes.find((q) => q.segs.some((g) => g.id === x.replaces));
    const i = scn.segs.findIndex((g) => g.id === x.replaces), seg = scn.segs[i], next = scn.segs[i + 1];
    const a = seg.start, b = next ? next.start - 0.15 : scn.end;
    const dur = ffprobeDuration(x.file), L = dur + (b - a - seg.dur); // the same silence after it as in the full video
    const vis = visuals.filter((v) => v.start < b && v.end > a).map((v) => ({ ...v, start: v.start - a, end: L }));
    const sub = subsFor([{ text: x.text, start: 0, dur }]);
    const nts = notes.filter((n) => n.start < b && n.end > a).map((n) => ({ start: Math.max(0, n.start - a), end: L }));
    const file = join(OUT, `x-clip-${x.id}.mp4`);
    await renderFrames({ out: OUT, data: { ...main, duration: L, visuals: vis, subs: sub, notes: nts }, file: join(OUT, `x-clip-${x.id}-v.mp4`) });
    mixAudio({ clips: [{ file: x.file, start: 0 }], duration: L, file: join(OUT, `x-clip-${x.id}.wav`) });
    mux({ video: join(OUT, `x-clip-${x.id}-v.mp4`), audio: join(OUT, `x-clip-${x.id}.wav`), file });
    xclips.push({ id: x.id, replaces: x.replaces, a, b, file, dur: ffprobeDuration(file) });
    log(`x-cut: ${x.id} in place of ${x.replaces} (${(b - a).toFixed(2)} s → ${L.toFixed(2)} s): "${x.text}"`);
  }
  const cut = (ranges) => {
    // input 0 ranges, with each clip put where its window was taken out
    const parts = [...ranges, ...xclips.filter((c) => c.a < s6.start)].sort((x, y) => (Array.isArray(x) ? x[0] : x.a) - (Array.isArray(y) ? y[0] : y.a));
    const f = parts.map((p, i) => (Array.isArray(p)
      ? `[0:v]trim=${p[0].toFixed(3)}:${p[1].toFixed(3)},setpts=PTS-STARTPTS[v${i}];[0:a]atrim=${p[0].toFixed(3)}:${p[1].toFixed(3)},asetpts=PTS-STARTPTS[a${i}]`
      : `[${1 + xclips.indexOf(p)}:v]setpts=PTS-STARTPTS[v${i}];[${1 + xclips.indexOf(p)}:a]asetpts=PTS-STARTPTS[a${i}]`)).join(";") +
      `;${parts.map((_, i) => `[v${i}][a${i}]`).join("")}concat=n=${parts.length}:v=1:a=1[v][a]`;
    run("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-i", join(OUT, "holder-xray-demo.mp4"), ...xclips.flatMap((c) => ["-i", c.file]), "-filter_complex", f, "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-crf", "18", "-preset", "medium", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", join(OUT, "x-cut.mp4")]);
    return ffprobeDuration(join(OUT, "x-cut.mp4"));
  };
  // 12-dic (d) §1: the full video's exploratory finding and median-return sentences (and what is on screen meanwhile)
  // are left out of the cut: each from its start to the start of the next sentence (or the end of its scene).
  const drop = sceneTimes.flatMap((sc) => sc.segs.map((sg, i) => (NOT_IN_X_CUT.includes(sg.id) ? [sg.start, sc.segs[i + 1]?.start ?? sc.end] : null))).filter(Boolean);
  drop.push(...xclips.map((c) => [c.a, c.b]));
  const minus = (parts) => parts.flatMap(([a, b]) => {
    let out = [[a, b]];
    for (const [x, y] of drop) out = out.flatMap(([p, q]) => (y <= p || x >= q ? [[p, q]] : [[p, x], [y, q]].filter(([u, w]) => w - u > 0.01)));
    return out;
  });
  log(`x-cut: leaving out ${NOT_IN_X_CUT.filter((id) => sceneTimes.some((sc) => sc.segs.some((sg) => sg.id === id))).join(", ") || "nothing"} (${drop.reduce((t, [a, b]) => t + b - a, 0).toFixed(1)} s)`);
  let xd = cut(minus([[0, s6.start], [s8.start, finalDur]]));
  log(`x-cut.mp4: ${xd.toFixed(2)} s ${xd <= X_MAX ? "(OK)" : `(over ${X_MAX} s: cutting again without scene 3b)`}`);
  if (xd > X_MAX && s3b) {
    xd = cut(minus([[0, s3b.start], [s3b.end, s6.start], [s8.start, finalDur]]));
    warnings.push(`x-cut: over ${X_MAX} s with all of scenes 1–5; made again without scene 3b: ${xd.toFixed(2)} s`);
    log(`x-cut.mp4 without scene 3b: ${xd.toFixed(2)} s ${xd <= X_MAX ? "(OK)" : "(STILL TOO LONG)"}`);
  }
  xCutDur = xd;
  if (xd > X_MAX) throw new Error(`${xd.toFixed(2)} s, over ${X_MAX} s even without scene 3b`);
});

// ---------- key frames ----------
rmSync(join(OUT, "frames"), { recursive: true, force: true });
mkdirSync(join(OUT, "frames"), { recursive: true });
const pickVis = (scene, type) => visuals.filter((v) => v.scene === scene && (!type || v.type === type));
const frameAt = [
  ["1-opening", (() => { const v = pickVis("s1")[0]; return v && v.end - 0.6; })()],
  ["2-ubf-entity-map", (() => { const v = pickVis("s2", "graph")[0]; return v && v.end - 0.4; })()],
  ["3-ubf-after", (() => { const v = pickVis("s3")[0]; return v && v.end - 0.6; })()],
  ["3b-second-case", (() => { const v = pickVis("s3b", "price")[0]; return v && v.end - 0.4; })()],
  ["4-live-token", (() => { const v = pickVis("s4", "web").find((x) => x.shotId === "live.deep") || pickVis("s4", "web").at(-1); return v && (v.start + v.end) / 2; })()],
  ["5-study", (() => { const v = pickVis("s5", "bars")[0] || pickVis("s5", "study")[0]; return v && v.end - 0.6; })()],
  ["6-close", duration - 0.4],
];
for (const [name, at] of frameAt) {
  if (at === undefined || at === null) continue;
  await optional(`key frame ${name}`, async () => run("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-ss", at.toFixed(2), "-i", join(OUT, "holder-xray-demo.mp4"), "-frames:v", "1", join(OUT, "frames", `${name}.png`)]));
}
log(`key frames in ${join(OUT, "frames")}`);

// ---------- thumbnail: the contrast (checker figures in grey vs the entity in orange, with the graph), 11-dic §1.4 ----------
await optional("thumbnail", async () => {
  const tv = thumbVisual(facts);
  if (shots[tv.shot]) {
    const dir = join(OUT, "thumb-tmp");
    rmSync(dir, { recursive: true, force: true });
    const at = 1.0;
    const v = { ...tv, shotId: tv.shot, shot: shots[tv.shot], start: 0, end: 2, scene: "thumb" };
    await previewFrames({ out: OUT, data: { ...main, duration: 2, visuals: [v], subs: [], notes: [] }, times: [at], dir });
    run("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-i", join(dir, `t${at.toFixed(1).padStart(6, "0")}.png`), "-vf", "scale=1280:720:flags=lanczos", join(OUT, "thumbnail.png")]);
    rmSync(dir, { recursive: true, force: true });
    log("thumbnail.png 1280x720");
  } else throw new Error(`shot ${tv.shot} missing`);
});

if (process.env.VIDEO_ONLY !== "main") {
  // ---------- GIF of scene 2 (entity map drawing); it goes to docs/screens: never from a rehearsal ----------
  if (!DRY || failTest("gif")) await optional("reveal.gif", async () => {
    if (failTest("gif")) throw new Error("forced failure (VIDEO_FAIL_TEST)");
    const g = pickVis("s2", "graph")[0];
    if (!g) throw new Error("no entity-map visual in scene 2");
    const gifLen = Math.min(7.5, Math.max(6, g.end - g.start));
    const gif = join(ROOT, "docs", "screens", "reveal.gif");
    for (const [w, fps] of [[800, 12], [720, 10], [640, 10]]) {
      run("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-ss", g.start.toFixed(2), "-t", gifLen.toFixed(2), "-i", join(OUT, "video-only.mp4"),
        "-vf", `fps=${fps},scale=${w}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`, gif]);
      const mb = statSync(gif).size / 1e6;
      log(`reveal.gif ${w}px ${fps} fps: ${mb.toFixed(2)} MB`);
      if (mb <= 5) break;
    }
  });
  // ---------- teaser: 1080×1080, scenes 1–3, no voice, big text ----------
  await optional("teaser", async () => {
    if (failTest("teaser")) throw new Error("forced failure (VIDEO_FAIL_TEST)");
    const { data } = teaserData();
    log(`rendering teaser (${data.duration.toFixed(1)} s)`);
    await renderFrames({ out: OUT, data, file: join(OUT, "teaser.mp4") });
    log(`teaser.mp4: ${ffprobeDuration(join(OUT, "teaser.mp4")).toFixed(2)} s`);
  });
  // ---------- README screenshots + home share card (11-dic (d) §3); production only ----------
  if (!DRY || failTest("screens")) await optional("docs/screens", async () => {
    if (failTest("screens")) throw new Error("forced failure (VIDEO_FAIL_TEST)");
    const { takeScreens } = await import("../screens.mjs");
    await takeScreens({ base: facts.base, dir: join(ROOT, "docs", "screens"), log });
  });
}

const capReq = shotsInfo.requests?.length ?? 0;
writeFileSync(join(OUT, "run.json"), JSON.stringify({ at: new Date().toISOString(), duration: finalDur, xCut: xCutDur, final: !!facts.study.final, voice: VOICE, requests: { facts: facts.requests.length, capture: capReq }, live: facts.live?.mint ?? null, warnings }, null, 2));
log(`done. requests to ${facts.base} this run: ${facts.requests.length} (facts) + ${capReq} (capture, incl. static assets)`);
if (warnings.length) {
  console.log(`\nWARNINGS (${warnings.length}): optional outputs, the full video is done`);
  for (const w of warnings) console.log(`  - ${w}`);
}
