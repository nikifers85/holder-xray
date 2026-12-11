// Captures the web material of the video from production, read-only: high-DPI screenshots of the blocks
// the narration talks about (narrow 540 px viewport at deviceScaleFactor 3), the boxes of the elements to
// zoom on and highlight, the EntityMap SVG (re-animated in the stage), and the home search box being typed.
// Writes video/out/shots/*.png and video/out/shots/shots.json.
// It never clicks Rescan / Run Deep X-ray; a request filter aborts any non-GET to /api/scan or /api/deep,
// scan event streams and /api/search (typing must not query CoinGecko).
import { chromium } from "playwright";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const VW = 540;
const DSF = 3;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

export async function capture({ base, out, hero, live, case2 = null, recent = [] }) {
  const dir = join(out, "shots");
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const shots = {};
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: VW, height: 1100 }, deviceScaleFactor: DSF, colorScheme: "dark", reducedMotion: "reduce" });
  const page = await context.newPage();
  const host = new URL(base).host;
  const requests = [];
  // Sliding-window limiter shared with the facts step (`recent` = its request times): ≤ 28 requests/min.
  const window = [...recent];
  async function slot() {
    for (;;) {
      const now = Date.now();
      while (window.length && window[0] < now - 60_000) window.shift();
      if (window.length < 28) { window.push(now); return; }
      await sleep(window[0] + 60_000 - now + 50);
    }
  }
  await page.route("**/*", async (route) => {
    const req = route.request();
    const u = new URL(req.url());
    if (u.host !== host) return route.continue();
    const h = req.headers();
    const bad = (req.method() !== "GET" && req.method() !== "HEAD") ||
      u.pathname.startsWith("/api/scan") || u.pathname.startsWith("/api/search");
    if (bad) { log("  BLOCKED", req.method(), u.pathname); return route.abort(); }
    // Not needed for the shots: Next.js link prefetches and the price chart's data.
    if ((h["next-router-prefetch"] && !u.pathname.startsWith("/t/")) || u.pathname.startsWith("/api/chart")) { if (process.env.VIDEO_DEBUG) log("  skip", u.pathname, JSON.stringify(h)); return route.abort(); }
    await slot();
    requests.push(`${req.method()} ${u.pathname}`);
    return route.continue();
  });
  // Static header (a sticky bar would cover element screenshots), no caret blink, no transitions.
  const STYLE = "header{position:static!important} *{transition:none!important;animation:none!important;caret-color:transparent!important} nextjs-portal{display:none!important}";

  async function open(path, waitText) {
    await page.goto(base + path, { waitUntil: "domcontentloaded", timeout: 150_000 });
    await page.addStyleTag({ content: STYLE });
    if (waitText) await page.getByText(waitText).first().waitFor({ timeout: 150_000 });
    await page.evaluate(() => document.fonts.ready);
    await sleep(800);
  }
  const box = (loc) => loc.evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; });
  async function boxOf(loc) { return (await loc.count()) ? box(loc.first()) : null; }

  /** Screenshot of [top, bottom] of the page (full width) plus named sub-boxes in image pixels. */
  async function shot(id, region, parts, extra = {}) {
    if (!region) { log(`  shot ${id}: region not found, skipped`); return null; }
    const pad = 18;
    const y0 = Math.max(0, Math.floor(region.y - pad));
    // padBottom: the Holders table ends exactly under its last row (no half row of the next one, 11-dic §1.5)
    const y1 = Math.ceil(region.y + region.h + (extra.padBottom ?? pad));
    const vw = page.viewportSize().width;
    const clip = { x: 0, y: y0, width: vw, height: y1 - y0 };
    const file = `${id}.png`;
    await page.screenshot({ path: join(dir, file), clip, fullPage: true });
    const rects = {};
    for (const [name, loc] of Object.entries(parts)) {
      const b = loc && typeof loc.evaluate === "function" ? await boxOf(loc) : loc;
      if (b) rects[name] = [b.x * DSF, (b.y - y0) * DSF, b.w * DSF, b.h * DSF].map((v) => Math.round(v));
      else log(`  shot ${id}: part "${name}" not found`);
    }
    shots[id] = { file, w: vw * DSF, h: clip.height * DSF, rects, url: page.url().replace(/^https?:\/\//, ""), ...extra };
    log(`  shot ${id}: ${shots[id].w}x${shots[id].h}, parts ${Object.keys(rects).join(", ")}`);
    return shots[id];
  }
  const union = (...bs) => {
    bs = bs.filter(Boolean);
    if (!bs.length) return null;
    const x0 = Math.min(...bs.map((b) => b.x)), y0 = Math.min(...bs.map((b) => b.y));
    const x1 = Math.max(...bs.map((b) => b.x + b.w)), y1 = Math.max(...bs.map((b) => b.y + b.h));
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  };

  async function mapSvg(id) {
    const svg = page.locator("#entities svg").first();
    if (!(await svg.count())) { log(`  ${id}: no entity map`); return; }
    shots[id] = { svg: await svg.evaluate((el) => el.outerHTML), url: page.url().replace(/^https?:\/\//, "") };
    log(`  ${id}: svg ${shots[id].svg.length} chars`);
  }

  async function tokenShots(prefix, withDeep, withHolders = false) {
    const checker = page.getByText("What a checker sees", { exact: true }).first().locator("xpath=..");
    const xray = page.getByText("What X-Ray sees", { exact: true }).first().locator("xpath=..");
    const header = page.locator("main h1").first().locator("xpath=ancestor::section[1]");
    const cx = { header: await boxOf(header), checker: await boxOf(checker), xray: await boxOf(xray) };
    await shot(`${prefix}.top`, union(cx.header, cx.checker, cx.xray), {
      header: header,
      checker,
      checkerTop10: checker.locator("p.num").first(),
      checkerLine: checker.getByText(/holder checker would call/).first(),
      xray,
      xrayHead: xray.locator("p.num").first(),
      beyond: xray.getByText(/Beyond the top|smaller holders/).first(),
      xrayNote: xray.getByText("Linked means probable common control", { exact: false }).first(),
    });
    await mapSvg(`${prefix}.map`);
    const e1 = page.locator("#entities details").first();
    const ev = e1.getByText("Evidence", { exact: true }).first().locator("xpath=..");
    await shot(`${prefix}.e1`, await boxOf(e1), {
      summary: e1.locator("summary").first(),
      arrivals: e1.getByText(/records no DEX buys|no DEX buys recorded/).first(),
      evidence: ev,
      corroborates: ev.locator("div.border-ray-dim").first(),
      evCard: ev.locator("div.rounded-lg").filter({ hasText: /^S1/ }).first(),
      txs: ev.locator("div.rounded-lg").filter({ hasText: /^S1/ }).first().locator("p").nth(1),
    });
    if (withDeep) {
      // #deep in newer builds; fall back to the section whose heading says "Deep X-ray".
      let deep = page.locator("#deep").first();
      if (!(await deep.count())) deep = page.locator("section").filter({ has: page.locator("h2", { hasText: "Deep X-ray" }) }).first();
      await shot(`${prefix}.deep`, await boxOf(deep), {
        title: deep.locator("h2").first(),
        estimate: deep.locator("p.text-xl").first(),
        detail: deep.locator("p.text-xl + p").first(),
        roots: deep.getByText("Shared funders:", { exact: false }).first().locator("xpath=.."),
      });
    }
    if (withHolders) await holdersShot(`${prefix}.holders`);
  }

  /** The Holders table (first rows), at a desktop width so every column fits; boxes per column. */
  async function holdersShot(id) {
    const sec = page.locator("section").filter({ has: page.locator("h2", { hasText: /^Holders$/ }) }).first();
    if (!(await sec.count())) { log(`  ${id}: no Holders section`); return; }
    await page.setViewportSize({ width: 1000, height: 1100 });
    await sleep(500);
    const scroller = sec.locator("table").first().locator("xpath=..");
    const over = await scroller.evaluate((el) => el.scrollWidth - el.clientWidth);
    if (over > 0) { await page.setViewportSize({ width: Math.min(1184, 1000 + over + 8), height: 1100 }); await sleep(500); }
    const table = sec.locator("table").first();
    const heads = (await table.locator("thead th").allInnerTexts()).map((x) => x.trim());
    const rows = table.locator("tbody tr");
    const n = Math.min(10, await rows.count());
    if (!n) { log(`  ${id}: empty table`); return; }
    const head = await box(table.locator("thead").first());
    const last = await box(rows.nth(n - 1));
    const bottom = last.y + last.h;
    const col = async (name) => {
      const i = heads.indexOf(name);
      if (i < 0) return null;
      const th = await box(table.locator("thead th").nth(i));
      return { x: th.x, y: th.y, w: th.w, h: bottom - th.y };
    };
    const cols = { rank: await col("#"), wallet: await col("Wallet"), pct: await col("% supply"), funder: await col("First SOL from"), avg: await col("Avg entry"), bs: await col("Buys/Sells") };
    // first listed wallet whose CoinGecko columns read "no DEX buys"
    let noDex = null;
    for (let i = 0; i < n && !noDex; i++) {
      const tds = rows.nth(i).locator("td");
      const iAvg = heads.indexOf("Avg entry"), iBs = heads.indexOf("Buys/Sells");
      if (iBs >= 0 && /no DEX buys/.test(await tds.nth(iBs).innerText())) noDex = union(iAvg >= 0 ? await box(tds.nth(iAvg)) : null, await box(tds.nth(iBs)));
    }
    const h2 = await boxOf(sec.locator("h2").first());
    await shot(id, union(h2, head, last), {
      table: union(head, last),
      holders: union(h2, cols.rank, cols.wallet, cols.pct),
      cgCols: union(cols.avg, cols.bs),
      noDex,
      funder: cols.funder,
    }, { columns: heads, padBottom: 2 });
    await page.setViewportSize({ width: VW, height: 1100 });
  }

  log("capture: hero", hero);
  await open(`/t/${hero}`, "What X-Ray sees");
  await tokenShots("hero", false);
  await sleep(3000);

  if (case2) {
    // Scene 3b: the second case's "Since this scan" block (baseline view, cached report: no scan is started).
    log("capture: case 2", case2);
    await open(`/t/${case2}`, "Since this scan");
    const sec = page.locator("section").filter({ has: page.locator("h2", { hasText: /^Since this scan$/ }) }).first();
    await shot("case2.since", await boxOf(sec), { since: sec, market: sec.locator("div.grid").first() });
    await sleep(3000);
  }

  if (live) {
    log("capture: home + search", live);
    await open("/", null);
    const q = page.locator("#q");
    await q.waitFor({ timeout: 150_000 });
    // Wait for React to hydrate the input, otherwise Enter would submit the plain HTML form.
    await page.waitForFunction(() => { const el = document.querySelector("#q"); return el && Object.keys(el).some((k) => k.startsWith("__reactProps")); }, null, { timeout: 150_000 });
    const form = q.locator("xpath=ancestor::form[1]");
    const btn = form.locator("button").first();
    const h1 = await boxOf(page.locator("main h1"));
    const fb = await boxOf(form);
    const region = union(h1 && { ...h1, y: h1.y - 70, h: h1.h + 70 }, fb && { ...fb, h: fb.h + 40 });
    const typing = [];
    const steps = [0, 3, 7, 12, 17, 22, 27, 32, 37, 41, live.length];
    for (const k of steps) {
      // Partial values are set on the DOM only (React does not see them, so no search request); the full
      // mint is typed for real and submitted below.
      if (k < live.length) await q.evaluate((el, v) => { el.value = v; el.focus(); }, live.slice(0, k));
      else { await q.fill(live); await q.focus(); }
      const s = await shot(`home.type${String(k).padStart(2, "0")}`, region, { input: q, button: btn, form });
      if (s) typing.push({ chars: k, file: s.file });
    }
    shots["home.typing"] = { ...shots[`home.type${String(live.length).padStart(2, "0")}`], seq: typing, mint: live };
    await sleep(1500);
    await q.press("Enter");
    log("  submitted; url", page.url());
    await page.waitForURL(`**/t/${live}`, { timeout: 150_000 });
    await page.addStyleTag({ content: STYLE });
    await page.getByText("What X-Ray sees").first().waitFor({ timeout: 150_000 });
    await sleep(1500);
    await tokenShots("live", true, true);
  }
  await browser.close();
  writeFileSync(join(dir, "shots.json"), JSON.stringify({ dsf: DSF, viewport: VW, shots, requests }, null, 2));
  log(`capture done: ${Object.keys(shots).length} shots, ${requests.length} requests to ${host}`);
  return { shots, requests };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const { readFileSync } = await import("node:fs");
  const out = join(process.cwd(), "video", "out");
  const f = JSON.parse(readFileSync(join(out, "facts.json"), "utf8"));
  await capture({ base: f.base, out, hero: f.hero.mint, live: f.live?.mint ?? null });
}
