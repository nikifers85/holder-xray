import { expect, test, type Page } from "@playwright/test";
import { unpaintedHorizons } from "../src/lib/reportCheck";

// Read-only production checks. Never clicks Rescan or Run Deep X-ray (shared RPC budget).
const UBF = "sinp3FLUBfTbB95YbpErcaWMhseckaaP9Z2LYjxpump";
const PRIZE = "9DPToU6fkfE49vM7LqjjtK6BFfKKuAVrQDaKAnwXSDy9";

function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

test("home: headline, search, live example, study figure, attribution", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Wallets aren");
  await expect(page.getByText("top wallets: one entity").first()).toBeVisible();
  await expect(page.getByText("Data by").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("token page: checker vs X-Ray, baseline view, since this scan, evidence", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto(`/t/${UBF}`, { waitUntil: "networkidle" });
  await expect(page.getByText("What a checker sees")).toBeVisible();
  await expect(page.getByText("39 of 39 top wallets: one entity")).toBeVisible();
  await expect(page.getByText(/Study baseline scan|Scanned/).first()).toBeVisible();
  await expect(page.getByText("Since this scan").first()).toBeVisible();
  await expect(page.getByText("Data by").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("control token PRIZE: synthetic, with the inferred registry note", async ({ page }) => {
  await page.goto(`/t/${PRIZE}`, { waitUntil: "networkidle" });
  await expect(page.getByText("issuer-like allocation pattern, inferred").first()).toBeVisible();
  await expect(page.getByText(/top wallets: one entity/).first()).toBeVisible();
});

test("report: fast, engines labelled, control section, final table", async ({ page }) => {
  const errors = trackErrors(page);
  const t = Date.now();
  const r = await page.goto("/report", { waitUntil: "domcontentloaded" });
  expect(r?.status()).toBe(200);
  expect(Date.now() - t).toBeLessThan(3_000);
  await expect(page.getByText("Control group: what its linked wallets are")).toBeVisible();
  await expect(page.getByText("Correction (9 Dec)")).toBeVisible();
  await expect(page.getByText(/v1\.2/).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("report paints every horizon the API marks ready (group table + E1–E4 columns)", async ({ request }) => {
  const api = await (await request.get("/api/study/results")).json();
  const ready: number[] = api.horizons.filter((h: { ready: boolean }) => h.ready).map((h: { h: number }) => h.h);
  const html = await (await request.get("/report")).text();
  expect(unpaintedHorizons(html, ready)).toEqual([]);
});

test("bags: connect picker and example wallet", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/bags", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Connect wallet" }).click();
  await expect(page.getByText("Solana wallets")).toBeVisible();
  await page.getByRole("button", { name: "Try an example wallet" }).click();
  await expect(page.getByText(/Example: /)).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("table tbody tr").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("method page and public API", async ({ page, request }) => {
  await page.goto("/method", { waitUntil: "networkidle" });
  await expect(page.getByText("issuer-like allocation pattern, inferred").first()).toBeVisible();
  const api = await request.get(`/api/v1/token/${UBF}`);
  expect(api.status()).toBe(200);
  const j = await api.json();
  expect(j.view).toBe("baseline");
  expect(j.axis.synthetic).toBe(true);
  const og = await request.get(`/t/${UBF}/opengraph-image`);
  expect(og.status()).toBe(200);
  expect(og.headers()["content-type"]).toContain("image/png");
});

test("study lines: no dry-run marks, preliminary or final sentence, death link, per-horizon deaths table", async ({ page, request }) => {
  const api = await (await request.get("/api/study/results")).json();
  expect(api.dryRun).toBe(false); // the real site never serves rehearsal data
  const final = api.horizons.some((h: { h: number; ready: boolean }) => h.h === 7 && h.ready);
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.getByText("DRY RUN · NOT REAL RESULTS")).toHaveCount(0);
  if (final) await expect(page.getByText(/Registered result, 7 days: \d+ of the \d+ flagged tokens were dead/)).toBeVisible();
  else {
    const line = page.locator('[data-study-line="preliminary"]');
    await expect(line).toContainText(/Of the \d+ tokens the registered engine \(v1\) flagged on 7 Dec, \d+ were dead after \d days/);
    await expect(line).toContainText("Product engine (v1.2)");
    await expect(line.getByRole("link", { name: "dead" })).toHaveAttribute("href", "/report#death");
  }
  await page.goto("/report", { waitUntil: "networkidle" });
  await expect(page.getByText("DRY RUN · NOT REAL RESULTS")).toHaveCount(0);
  await expect(page.locator("#death")).toContainText("Death = liquidity");
  await expect(page.locator("[data-synthetic-deaths]")).toContainText("engine v1 (registered)");
  await expect(page.getByText("Note (11 Dec 2026).")).toBeVisible();
});
