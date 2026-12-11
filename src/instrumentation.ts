export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // Warm-up before the server takes requests (Addendum 11-dic (d) §2): the study tables from their stored copy
    // and the home page's candidate list, so the first visit after a deploy does not pay for them.
    try {
      const t = Date.now();
      const { cachedExploratory, cachedStudy } = await import("./lib/analysis");
      const { bestLiveExample, stillLiveHistory } = await import("./lib/deep");
      for (const e of ["v1", "v1.1", "v1.2"] as const) cachedStudy(e);
      cachedExploratory();
      bestLiveExample();
      (await import("./lib/listing")).listReports();
      stillLiveHistory();
      console.log(`[startup] warm-up ${Date.now() - t} ms`);
    } catch (e) {
      console.error(`[startup] warm-up failed: ${(e as Error).message}`);
    }
    const { startJobs } = await import("./lib/jobs");
    startJobs();
  }
}
