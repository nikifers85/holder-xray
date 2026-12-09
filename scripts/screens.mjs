// Screenshots of production for the README (read-only). Run: node scripts/screens.mjs
import { chromium } from "playwright";
import { writeFile } from "node:fs/promises";
const BASE = process.env.E2E_BASE_URL || "https://holder-xray.up.railway.app";
const UBF = "sinp3FLUBfTbB95YbpErcaWMhseckaaP9Z2LYjxpump";
const pages = [["home", "/"], ["token-sinp3F", `/t/${UBF}`], ["report", "/report"], ["bags", "/bags"]];
const browser = await chromium.launch();
for (const [w, h] of [[390, 844], [1440, 900]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w === 390 ? 2 : 1 });
  const page = await ctx.newPage();
  for (const [name, path] of pages) {
    await page.goto(BASE + path, { waitUntil: "networkidle", timeout: 90_000 });
    if (name === "bags") {
      await page.getByRole("button", { name: "Try an example wallet" }).click();
      await page.locator("table tbody tr").first().waitFor({ timeout: 60_000 });
    }
    await page.screenshot({ path: `docs/screens/${name}-${w}.png`, fullPage: false });
    console.log("saved", name, w);
  }
  await ctx.close();
}
await browser.close();
const og = await fetch(`${BASE}/t/${UBF}/opengraph-image`);
await writeFile("docs/screens/og-token-sinp3F.png", Buffer.from(await og.arrayBuffer()));
console.log("saved og", og.status);
