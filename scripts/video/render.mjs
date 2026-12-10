// Frame renderer: opens stage.html (file://) in Chromium at the output size, calls render(t) for every
// frame, screenshots it and pipes the JPEGs into ffmpeg. Also mixes the narration track.
import { chromium } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import { copyFileSync, cpSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..");
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

export function ffprobeDuration(file) {
  return parseFloat(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString());
}

/** Writes the stage (html, js, data, logo) into out/stage and returns its URL. Shots are linked by path. */
export function prepareStage(out, data) {
  const dir = join(out, "stage");
  mkdirSync(join(dir, "assets"), { recursive: true });
  copyFileSync(join(HERE, "stage.html"), join(dir, "index.html"));
  copyFileSync(join(HERE, "stage.js"), join(dir, "stage.js"));
  copyFileSync(join(ROOT, "public", "coingecko-logo-dark.png"), join(dir, "assets", "coingecko-logo-dark.png"));
  cpSync(join(HERE, "fonts"), join(dir, "fonts"), { recursive: true }); // local OFL fonts, no Google Fonts at render time
  writeFileSync(join(dir, "data.js"), `window.DATA = ${JSON.stringify(data)};\n`);
  return pathToFileURL(join(dir, "index.html")).href;
}

function withShotPaths(data) {
  return { ...data, visuals: data.visuals.map((v) => (v.shot?.file || v.shot?.seq ? { ...v, shot: { ...v.shot, file: v.shot.file ? `../shots/${v.shot.file}` : undefined, seq: v.shot.seq?.map((s) => ({ ...s, file: `../shots/${s.file}` })) } } : v)) };
}

/** Single PNG frames at the given times (for checking framing without a full render). */
export async function previewFrames({ out, data, times, dir }) {
  const url = prepareStage(out, withShotPaths(data));
  mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: data.W, height: data.H }, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => log("stage error:", e.message));
  await page.route(/^https?:/, (r) => r.abort()); // the stage is local only (fonts, logo, shots)
  await page.goto(url);
  await page.waitForFunction(() => typeof window.render === "function", null, { timeout: 30_000 });
  await page.evaluate(() => window.ready());
  for (const t of times) {
    await page.evaluate((x) => window.render(x), t);
    await page.screenshot({ path: join(dir, `t${t.toFixed(1).padStart(6, "0")}.png`) });
  }
  await browser.close();
}

/** Renders data.duration seconds at `fps` into `file` (video only, h264). */
export async function renderFrames({ out, data, file, fps = 30, crf = 18 }) {
  // Shots are read from out/shots via a relative path from out/stage.
  data = withShotPaths(data);
  const url = prepareStage(out, data);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: data.W, height: data.H }, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => log("stage error:", e.message));
  await page.route(/^https?:/, (r) => r.abort()); // the stage is local only (fonts, logo, shots)
  await page.goto(url);
  await page.waitForFunction(() => typeof window.render === "function", null, { timeout: 30_000 });
  await page.evaluate(() => window.ready());
  const n = Math.round(data.duration * fps);
  const ff = spawn("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(fps), "-i", "-",
    "-c:v", "libx264", "-preset", "medium", "-crf", String(crf), "-pix_fmt", "yuv420p", "-r", String(fps), file], { stdio: ["pipe", "inherit", "inherit"] });
  const done = new Promise((res, rej) => ff.on("close", (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exited ${c}`)))));
  const t0 = Date.now();
  for (let i = 0; i < n; i++) {
    await page.evaluate((t) => window.render(t), i / fps);
    const buf = await page.screenshot({ type: "jpeg", quality: 93 });
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
    if (i % (fps * 10) === 0) log(`  frame ${i}/${n} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  }
  ff.stdin.end();
  await done;
  await browser.close();
  log(`  rendered ${file} (${n} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
}

/** Narration track: every clip at its start time, loudness-normalised, 48 kHz stereo. */
export function mixAudio({ clips, duration, file }) {
  const args = ["-y", "-hide_banner", "-loglevel", "error"];
  clips.forEach((c) => args.push("-i", c.file));
  const parts = clips.map((c, i) => `[${i}:a]aresample=48000,aformat=channel_layouts=mono,adelay=${Math.round(c.start * 1000)}:all=1[a${i}]`);
  const mix = `${clips.map((_, i) => `[a${i}]`).join("")}amix=inputs=${clips.length}:normalize=0:dropout_transition=0,apad,atrim=0:${duration.toFixed(3)},loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,aformat=channel_layouts=stereo[out]`;
  args.push("-filter_complex", [...parts, mix].join(";"), "-map", "[out]", "-c:a", "pcm_s16le", file);
  execFileSync("ffmpeg", args, { stdio: ["ignore", "inherit", "inherit"] });
}

export function mux({ video, audio, file }) {
  execFileSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-i", video, "-i", audio, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", file], { stdio: ["ignore", "inherit", "inherit"] });
}
