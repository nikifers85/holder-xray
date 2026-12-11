// Dress rehearsal only (Addendum 11-dic §0): preload that moves this process's clock to HX_FAKE_NOW and lets it
// tick from there. Refuses to load where the study jobs run (RUN_JOBS=1) or without STUDY_DRY_RUN=1.
//   STUDY_DRY_RUN=1 HX_FAKE_NOW=2026-12-14T12:30:00Z node --require ./scripts/dryrun-clock.cjs node_modules/next/dist/bin/next start
if (process.env.RUN_JOBS === "1" || process.env.STUDY_DRY_RUN !== "1") throw new Error("dryrun-clock: only with STUDY_DRY_RUN=1 and without RUN_JOBS=1");
const target = Date.parse(process.env.HX_FAKE_NOW || "");
if (!Number.isFinite(target)) throw new Error("dryrun-clock: set HX_FAKE_NOW to an ISO time");
const RealDate = Date;
const offset = target - RealDate.now();
class FakeDate extends RealDate {
  constructor(...a) {
    if (a.length === 0) super(RealDate.now() + offset);
    else super(...a);
  }
  static now() {
    return RealDate.now() + offset;
  }
}
// Own copies of the statics: Next.js wraps the global Date by copying its own properties.
FakeDate.parse = RealDate.parse;
FakeDate.UTC = RealDate.UTC;
globalThis.Date = FakeDate;
console.log(`[dry-run] clock set to ${new FakeDate().toISOString()}`);
