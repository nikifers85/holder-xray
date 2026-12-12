import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { Report } from "@/lib/scan";

// Addendum 12-dic §1.1: an on-demand scan (a new token, or a rescan of a study token) never enters a study figure or
// list: home page study block and footer, rankings, /report and /api/study/results (all read the pinned baselines).
const fx = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "popcat-2026-12-12.json"), "utf8")) as { report: Report };
const T0 = "2026-12-07T10:53:55.000Z";
const mk = (mint: string, linked: number, at: number): Report => {
  const r = structuredClone(fx.report);
  r.mint = mint;
  r.token = { ...r.token, symbol: mint.slice(0, 4) };
  r.generatedAt = at;
  // `linked` person wallets share one first funder through a relay (an S1 group the engine merges).
  const persons = r.holders.filter((h) => h.kind === "person").slice(0, linked);
  for (const h of persons) h.funding = { funder: `Relay-${h.address}`, root: "RootW", hops: [`Relay-${h.address}`, "RootW"], rootKind: "wallet", rootNote: "relay", lamports: 1e8, ts: 1796000000, signature: `sig-${h.address}` };
  r.groups = linked >= 2 ? [{ id: "S1-1", signal: "S1", members: persons.map((h) => h.address), via: "RootW", confidence: "high", evidence: { signal: "S1", text: "x", txs: [], accounts: [] } }] : [];
  return r;
};

async function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hx-iso-"));
  process.env.DATA_DIR = dir;
  const entry = (mint: string, group: string) => ({ mint, symbol: mint.slice(0, 4), name: mint, group, launchpad: group === "control" ? "control" : "pump.fun", pool: null, dex: null, poolCreatedAt: null, t0: { priceUsd: 1, fdvUsd: 1, liquidityUsd: 1e5, volume24hUsd: 1e5 } });
  fs.writeFileSync(path.join(dir, "cohort.json"), JSON.stringify({ t0: T0, rules: "x", universe: { pools: 0, plausibleMints: 0, afterPoolAge: 0 }, cohort: [entry("CohA", "cohort"), entry("CohB", "cohort")], control: [entry("CtlC", "control")] }));
  const g = globalThis as Record<string, unknown>;
  for (const k of Object.keys(g)) if (k.startsWith("__hx")) delete g[k];
  vi.resetModules();
  const db = await import("@/lib/db");
  const put = (r: Report) => db.getDb().prepare("INSERT INTO snapshots (mint, day, taken_at, json) VALUES (?, 't0', ?, ?)").run(`${r.mint}:baseline`, r.generatedAt, JSON.stringify(r));
  const save = (r: Report) => db.getDb().prepare("INSERT INTO reports (mint, json, created_at) VALUES (?, ?, ?) ON CONFLICT(mint) DO UPDATE SET json = excluded.json, created_at = excluded.created_at").run(r.mint, JSON.stringify(r), r.generatedAt);
  const t = Date.parse(T0);
  for (const r of [mk("CohA", 6, t + 60_000), mk("CohB", 0, t + 120_000), mk("CtlC", 0, t + 180_000)]) { put(r); save(r); }
  return { db, save, t };
}

async function views() {
  const { studyListing } = await import("@/lib/listing");
  const { homeRanking } = await import("@/lib/tracked");
  const { computeStudy } = await import("@/lib/analysis");
  const s = studyListing();
  const study = computeStudy("v1.2");
  return JSON.stringify({ s, ranking: [homeRanking(s.rows, "independent"), homeRanking(s.rows, "hidden")], headline: study.headline, n: study.n, rows: study.rows, pads: study.launchpads });
}

describe("on-demand scans stay out of the study", () => {
  it("a new token and a rescan of a study token change no study figure, list or ranking", async () => {
    const { save, t } = await setup();
    const before = await views();
    const { studyListing } = await import("@/lib/listing");
    expect(studyListing()).toMatchObject({ cohort: 2, control: 1, finishedAt: t + 180_000 });
    const { homeRanking } = await import("@/lib/tracked");
    expect(homeRanking(studyListing().rows, "independent").map((r) => r.mint)).toEqual(["CohA"]);
    // POPCAT-like on-demand scan of a new token, then a rescan of CohB where 10 wallets now link.
    save(mk("PopNew", 12, Date.parse("2026-12-12T08:47:00Z")));
    save(mk("CohB", 10, Date.parse("2026-12-12T09:00:00Z")));
    const g = globalThis as Record<string, unknown>;
    for (const k of Object.keys(g)) if (k.startsWith("__hx")) delete g[k];
    expect(await views()).toBe(before);
    const { listReports } = await import("@/lib/listing");
    expect(listReports().length).toBe(4); // the token pages still see every scan
    // Control: a ranking built from the latest scans (the old home page) would have changed.
    const { homeRanking: rank } = await import("@/lib/tracked");
    expect(rank(listReports(), "independent").map((r) => r.mint)).toEqual(["CohB", "CohA"]);
  });
});

describe("deaths-by-day chart (12-dic (b) §1.4)", () => {
  it("its points are the registered outcomes, the same numbers as the /report tables and /api/study/results", async () => {
    const { db, t } = await setup();
    // 1-day outcomes: CohA dead (liquidity < $5k), CohB and CtlC alive. No 3/5/7-day rows yet.
    const out = (mint: string, liq: number) =>
      db.getDb().prepare("INSERT INTO snapshots (mint, day, taken_at, json) VALUES (?, 'h1', ?, ?)").run(`${mint}:outcome`, t + 86400_000,
        JSON.stringify({ h: 1, t0Price: { price: 1, at: t, source: "ohlcv" }, price: { price: 1, at: t + 86400_000, source: "ohlcv" }, snap: { takenAt: t + 86400_000, priceUsd: 1, liquidityUsd: liq, volume24hUsd: 1e5 } }));
    out("CohA", 100); out("CohB", 1e5); out("CtlC", 1e5);
    const { cachedStudy, computeStudy } = await import("@/lib/analysis");
    const { deathCurve } = await import("@/lib/verdicts");
    const before = JSON.stringify(computeStudy("v1"));
    const s = cachedStudy("v1");
    const curve = deathCurve(s, "2026-12-07T10:53:55.000Z")!;
    const { GET } = await import("@/app/api/study/results/route");
    const api = await (await GET()).json();
    const h1 = api.horizons.find((h: { h: number }) => h.h === 1);
    const syn = (f: boolean) => h1.synthetic.find((g: { synthetic: boolean }) => g.synthetic === f);
    const pts = Object.fromEntries(curve.series.map((x) => [x.key, x.points.map((p) => [p.h, p.deaths, p.n])]));
    expect(pts).toEqual({
      synthetic: syn(true).deathN ? [[1, syn(true).deaths, syn(true).deathN]] : [],
      rest: [[1, syn(false).deaths, syn(false).deathN]],
      control: [[1, h1.control.deaths, h1.control.n]],
    });
    expect(pts.control).toEqual([[1, 0, 1]]);
    expect(curve.preliminary).toBe(true);
    expect(curve.due.map((d) => d.h)).toEqual([3, 5, 7]);
    expect(curve.due[2].at).toBe("2026-12-14T11:53:55.000Z");
    // Drawing it changes no study figure.
    expect(JSON.stringify(computeStudy("v1"))).toBe(before);
  });
});

describe("a rescan of a cohort token (12-dic (c) §3.2)", () => {
  it("leaves its token page, embed card, Deep X-ray context, home page and the video's reads on the 7 Dec baseline", async () => {
    const { save, t } = await setup();
    const scan = await import("@/lib/scan");
    const { reportPayload } = await import("@/lib/payload");
    const { deepContext } = await import("@/lib/deep");
    const { GET: embed } = await import("@/app/embed/[mint]/route");
    const { GET: api } = await import("@/app/api/report/[mint]/route");
    const page = () => {
      const v = scan.loadView("CohA")!; // the token page's default view (/t/CohA) and the OG card
      return JSON.stringify({ view: v.info.view, at: v.report.generatedAt, payload: reportPayload(v.report, { highConfidenceOnly: false, includeNonPersons: false }) });
    };
    const card = async () => (await embed(new Request("http://x/embed/CohA"), { params: Promise.resolve({ mint: "CohA" }) })).text();
    const video = async () => { const j = await (await api(new Request("http://x/api/report/CohA?view=baseline"), { params: Promise.resolve({ mint: "CohA" }) })).json(); return JSON.stringify({ r: j.report, axis: j.axis, since: j.since }); };
    const before = { page: page(), card: await card(), deep: JSON.stringify(deepContext("CohA", null)), home: await views(), video: await video() };
    // Rescan (stored the way scanToken stores it: the reports row), with a different picture: no linked wallets now.
    save(mk("CohA", 0, Date.parse("2026-12-12T15:00:00Z")));
    const g = globalThis as Record<string, unknown>;
    for (const k of Object.keys(g)) if (k.startsWith("__hx")) delete g[k];
    expect(page()).toBe(before.page);
    expect(await card()).toBe(before.card);
    expect(JSON.stringify(deepContext("CohA", null))).toBe(before.deep);
    expect(await views()).toBe(before.home);
    expect(await video()).toBe(before.video);
    // The baseline is untouched and the rescan is one click away (the page's Baseline / Latest switch).
    expect(scan.loadView("CohA")!.info).toEqual({ view: "baseline", baselineAt: t + 60_000, latestAt: Date.parse("2026-12-12T15:00:00Z") });
    expect(scan.loadView("CohA", "latest")!.report.generatedAt).toBe(Date.parse("2026-12-12T15:00:00Z"));
    // A plain scan request inside 14 days serves the stored scan (no RPC); Rescan (force) runs a new one.
    const { startScan, FRESH_MS } = await import("@/lib/scanManager");
    expect(FRESH_MS).toBe(14 * 24 * 3600_000);
    expect(startScan("CohA", "test-visitor").status).toBe("cached");
  });
});
