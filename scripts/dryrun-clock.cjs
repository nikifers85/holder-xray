// Dress rehearsal only (Addendum 11-dic §0, (b) §A.2/A.6): preload that moves this process's clock to HX_FAKE_NOW
// and lets it run from there, HX_CLOCK_SPEED times faster (default 1).
//   STUDY_DRY_RUN=1 HX_FAKE_NOW=2026-12-14T12:30:00Z node --require ./scripts/dryrun-clock.cjs node_modules/next/dist/bin/next start
// In production (a Railway container, or RUN_JOBS=1) it does nothing and writes an error line to the log.
const env = process.env;
const production = !!(env.RAILWAY_ENVIRONMENT_ID || env.RAILWAY_PROJECT_ID || env.RAILWAY_SERVICE_ID || env.RAILWAY_ENVIRONMENT) || env.RUN_JOBS === "1";
if (production) {
  console.error(`[dry-run] ${new Date().toISOString()} ERROR dryrun-clock ignored: dress-rehearsal switches are refused in production`);
} else if (env.STUDY_DRY_RUN !== "1") {
  throw new Error("dryrun-clock: only with STUDY_DRY_RUN=1");
} else {
  const target = Date.parse(env.HX_FAKE_NOW || "");
  if (!Number.isFinite(target)) throw new Error("dryrun-clock: set HX_FAKE_NOW to an ISO time");
  const speed = Number(env.HX_CLOCK_SPEED || 1);
  const RealDate = Date;
  const real0 = RealDate.now();
  const now = () => Math.round(target + (RealDate.now() - real0) * speed);
  class FakeDate extends RealDate {
    constructor(...a) {
      if (a.length === 0) super(now());
      else super(...a);
    }
    static now() {
      return now();
    }
  }
  // Own copies of the statics: Next.js wraps the global Date by copying its own properties.
  FakeDate.parse = RealDate.parse;
  FakeDate.UTC = RealDate.UTC;
  globalThis.Date = FakeDate;
  console.log(`[dry-run] clock set to ${new FakeDate().toISOString()} (x${speed})`);
}
