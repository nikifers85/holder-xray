// Records the demo against production with Playwright and writes video/out/raw.webm,
// video/out/facts.json and video/out/timeline.json (scene times + subtitle texts).
// Usage: node scripts/video/record.mjs   (then build.mjs; `npm run video` runs both)
import { chromium } from "playwright";
import { mkdirSync, writeFileSync, renameSync, rmSync, existsSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { BASE, loadFacts } from "./facts.mjs";
import { scenes } from "./scenes.mjs";
import { cards } from "./cards.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = join(ROOT, "video", "out");
const VIEW = { width: 1280, height: 720 }; // recorded at 1280x720; build.mjs scales to 1920x1080 before burning subtitles
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

mkdirSync(join(OUT, "cards"), { recursive: true });
const rawDir = join(OUT, "raw");
rmSync(rawDir, { recursive: true, force: true });

log("reading facts from", BASE);
const facts = await loadFacts(ROOT);
const cardHtml = cards(facts, BASE);
for (const [k, html] of Object.entries(cardHtml)) writeFileSync(join(OUT, "cards", `${k}.html`), html);

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: VIEW,
  colorScheme: "dark",
  recordVideo: { dir: rawDir, size: VIEW },
});
const page = await context.newPage();
const videoT0 = Date.now();
const now = () => (Date.now() - videoT0) / 1000;

// Safety net: block anything that would start a scan or spend RPC credits.
await page.route("**/*", (route) => {
  const req = route.request();
  const u = new URL(req.url());
  const bad = req.method() !== "GET" && (u.pathname.startsWith("/api/scan") || u.pathname.startsWith("/api/deep"));
  if (bad || (u.pathname.startsWith("/api/scan/") && req.method() === "GET")) {
    log("BLOCKED", req.method(), u.pathname);
    return route.abort();
  }
  return route.continue();
});

async function animateTo(y, ms) {
  await page.evaluate(([y, ms]) => new Promise((res) => {
    const max = document.documentElement.scrollHeight - innerHeight;
    const s = scrollY, d = Math.max(0, Math.min(max, y)) - s, t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      window.scrollTo({ top: s + d * e, behavior: "instant" });
      k < 1 ? requestAnimationFrame(step) : res();
    };
    requestAnimationFrame(step);
  }), [y, ms]);
}
const yOf = (loc, offset) => loc.evaluate((el, o) => el.getBoundingClientRect().top + scrollY - o, offset);

const h = {
  async goto(path, waitText) {
    const t = now();
    await page.goto(BASE + path, { waitUntil: "commit", timeout: 60_000 });
    if (waitText) await page.getByText(waitText).first().waitFor({ timeout: 30_000 });
    log(`  ${path} shown after ${(now() - t).toFixed(1)} s`);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  },
  async scrollToText(text, offset = 90, ms = 1500) {
    // Exact match for one-word labels ("Evidence" must not hit "See the evidence"); substring otherwise.
    const loc = page.getByText(text, { exact: !text.includes(" ") }).first();
    if (!(await loc.count())) return log("  (text not found, no scroll):", text);
    await animateTo(await yOf(loc, offset), ms);
  },
  async scrollToSel(sel, offset = 90, ms = 1500) {
    const loc = page.locator(sel).first();
    if (!(await loc.count())) return log("  (selector not found, no scroll):", sel);
    await animateTo(await yOf(loc, offset), ms);
  },
  async scrollBy(dy, ms = 1200) {
    await animateTo((await page.evaluate(() => scrollY)) + dy, ms);
  },
  async searchMint(mint) {
    const q = page.locator("#q");
    await q.click();
    await q.pressSequentially(mint, { delay: 35 });
    await sleep(500);
    await q.press("Enter");
    await page.waitForURL(`**/t/${mint}`, { timeout: 30_000 });
    await page.getByText("What a checker sees").first().waitFor({ timeout: 30_000 });
    await animateTo(0, 300);
  },
  async clickExampleWallet() {
    await sleep(1200);
    await page.getByRole("button", { name: "Try an example wallet" }).click();
    const t = now();
    await page.getByText("Example:").first().waitFor({ timeout: 8_000 }).catch(() => log("  example wallet result not shown in time"));
    log(`  example wallet result after ${(now() - t).toFixed(1)} s`);
    await sleep(600);
    await h.scrollToText("a public wallet that sits", 150, 1200);
  },
  async card(name) {
    await page.goto(pathToFileURL(join(OUT, "cards", `${name}.html`)).href);
  },
  // /report figures that the JSON API does not expose (v1.2 headline, exploratory E1 table).
  async scrapeReport() {
    const text = await page.locator("main, body").first().innerText();
    const m = text.match(/In (\d+) of (\d+) scanned tokens, one entity controls/);
    const synthetic = m ? { n: +m[1], of: +m[2] } : null;
    const title = page.getByText("E1 · Deaths by decile", { exact: false }).first();
    let rows = [];
    if (await title.count()) {
      rows = await title.locator("xpath=..").locator("tbody tr").evaluateAll((trs) => trs.map((tr) => [...tr.querySelectorAll("td")].map((td) => td.innerText.trim())));
      rows = rows.map((c) => ({ label: c[0], n: c[1], stat: c[2], d1: c[3], d3: c[4], d5: c[5], d7: c[6] }));
    }
    facts.report = { synthetic, e1: { rows }, source: `${BASE}/report (rendered page)` };
    log("  /report scraped:", JSON.stringify(facts.report.synthetic), `${rows.length} E1 rows`);
  },
};

const timeline = { scenes: [], subs: [] };
for (const sc of scenes) {
  const start = now();
  log(`scene ${sc.id} @ ${start.toFixed(1)} s`);
  for (const [i, [at, fn]] of sc.steps.entries()) {
    const wait = start + at - now();
    if (wait > 0) await sleep(wait * 1000);
    // A step may use the time until the next step (or the scene end); after that the scene moves on.
    const until = start + (sc.steps[i + 1]?.[0] ?? sc.seconds);
    const t = now();
    const res = await Promise.race([
      fn({ page, h, f: facts }).then(() => "ok", (e) => `failed: ${e.message.split("\n")[0]}`),
      sleep(Math.max(1, until - t) * 1000).then(() => "timed out"),
    ]);
    log(`  step @${at}s of ${sc.id}: ${res} (${(now() - t).toFixed(1)} s)`);
  }
  const rest = start + sc.seconds - now();
  if (rest > 0) await sleep(rest * 1000);
  const end = now();
  timeline.scenes.push({ id: sc.id, start, end });
  // Subtitle text is built after the steps so it can use what the page showed (e.g. /report).
  for (const [off, dur, text] of sc.subs(facts)) {
    timeline.subs.push({ scene: sc.id, start: start + off, end: Math.min(start + off + dur, end), text });
  }
}

await page.close();
const raw = await page.video().path();
await context.close();
await browser.close();
renameSync(raw, join(OUT, "raw.webm"));
if (existsSync(rawDir) && !readdirSync(rawDir).length) rmSync(rawDir, { recursive: true, force: true });
writeFileSync(join(OUT, "facts.json"), JSON.stringify(facts, null, 2));
writeFileSync(join(OUT, "timeline.json"), JSON.stringify(timeline, null, 2));
log("recorded", join(OUT, "raw.webm"), `${now().toFixed(1)} s`);
