// Screenshots for docs/screens: node scripts/screens.mjs <baseUrl> <outDir>
import { chromium } from "playwright";
const base = process.argv[2] || "http://localhost:3456";
const out = process.argv[3] || "docs/screens";
const pages = [["home", "/"], ["token-sinp3F", "/t/sinp3FLUBfTbB95YbpErcaWMhseckaaP9Z2LYjxpump"], ["report", "/report"]];
const browser = await chromium.launch();
for (const w of [1440, 390]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: w === 390 ? 844 : 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  for (const [name, path] of pages) {
    await page.goto(base + path, { waitUntil: "networkidle", timeout: 180_000 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${out}/${name}-${w}.png`, fullPage: true });
    console.log("saved", `${out}/${name}-${w}.png`);
  }
  await ctx.close();
}
await browser.close();
