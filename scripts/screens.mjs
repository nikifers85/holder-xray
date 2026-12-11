// Screenshots of production for the README (read-only): home, token, report and bags at 390 and 1440 px, plus the
// share cards. Run alone with `node scripts/screens.mjs`; `npm run video` (real run) calls takeScreens() too
// (Addendum 11-dic (d) §3).
import { chromium } from "playwright";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const UBF = "sinp3FLUBfTbB95YbpErcaWMhseckaaP9Z2LYjxpump";

export async function takeScreens({ base = process.env.E2E_BASE_URL || "https://holder-xray.up.railway.app", dir = "docs/screens", log = console.log } = {}) {
  const pages = [["home", "/"], ["token-sinp3F", `/t/${UBF}`], ["report", "/report"], ["bags", "/bags"]];
  const browser = await chromium.launch();
  try {
    for (const [w, h] of [[390, 844], [1440, 900]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w === 390 ? 2 : 1 });
      const page = await ctx.newPage();
      for (const [name, path] of pages) {
        await page.goto(base + path, { waitUntil: "networkidle", timeout: 90_000 });
        if (name === "bags") {
          await page.getByRole("button", { name: "Try an example wallet" }).click();
          await page.locator("table tbody tr").first().waitFor({ timeout: 60_000 });
        }
        await page.screenshot({ path: join(dir, `${name}-${w}.png`), fullPage: false });
        log(`screens: ${name}-${w}.png`);
      }
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
  for (const [file, path] of [["og-token-sinp3F.png", `/t/${UBF}/opengraph-image`], ["og-home.png", "/opengraph-image"]]) {
    const res = await fetch(base + path);
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
    await writeFile(join(dir, file), Buffer.from(await res.arrayBuffer()));
    log(`screens: ${file}`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await takeScreens();
