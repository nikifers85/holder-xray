export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // Warm-up before the server takes requests (Addendum 11-dic (d) §2): the study tables from their stored copy
    // and the home page's candidate list, so the first visit after a deploy does not pay for them.
    try {
      const t = Date.now();
      const { cachedExploratory, cachedStudy } = await import("./lib/analysis");
      const { bestLiveExample, stillLiveHistory } = await import("./lib/deep");
      const { listReports, studyListing } = await import("./lib/listing");
      const parts: string[] = [];
      const step = (name: string, fn: () => unknown) => { const s = Date.now(); fn(); parts.push(`${name} ${Date.now() - s}`); };
      step("study", () => { for (const e of ["v1", "v1.1", "v1.2"] as const) cachedStudy(e); cachedExploratory(); });
      step("live", bestLiveExample);
      step("listing", () => { listReports(); studyListing(); });
      step("history", stillLiveHistory);
      console.log(`[startup] warm-up ${Date.now() - t} ms (${parts.join(", ")})`);
    } catch (e) {
      console.error(`[startup] warm-up failed: ${(e as Error).message}`);
    }
    const { startJobs } = await import("./lib/jobs");
    startJobs();
    // First render of the pages, in the background after startup (no health-check wait since 11-dic (e)): the
    // first visit after a deploy only pays the cold render if it arrives in the first seconds.
    const g = globalThis as unknown as { __hxPagesWarm?: boolean };
    setTimeout(async () => {
      const t = Date.now();
      const base = `http://127.0.0.1:${process.env.PORT || 3000}`;
      for (const p of ["/", "/report"]) {
        try {
          await fetch(base + p, { signal: AbortSignal.timeout(60_000) });
        } catch {
          /* a failed warm-up only means a slower first visit */
        }
      }
      g.__hxPagesWarm = true;
      console.log(`[startup] pages warm in ${Date.now() - t} ms`);
    }, 0);
  }
}
