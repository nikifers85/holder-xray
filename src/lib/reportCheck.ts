// Regression guard for Addendum 11-dic §0: every horizon the study marks ready must be painted on /report
// (its table by group and its column in the exploratory tables E1–E4). Pure HTML check, shared by the jobs
// watchdog, the unit tests and the production e2e.

export const EXPLORATORY_TABLES = ["E1", "E2", "E3", "E4"] as const;

/** Problems found in /report's HTML for the given ready horizons (empty = all painted). */
export function unpaintedHorizons(html: string, readyHorizons: number[]): string[] {
  const problems: string[] = [];
  for (const h of readyHorizons) {
    const block = new RegExp(`data-horizon="${h}"[^>]*data-ready="([01])"`).exec(html);
    if (!block) problems.push(`h${h}: no horizon block`);
    else if (block[1] !== "1") problems.push(`h${h}: group table shows "Available after"`);
    for (const id of EXPLORATORY_TABLES) {
      const start = html.indexOf(`data-ex="${id}"`);
      if (start < 0) {
        problems.push(`h${h}: ${id} table missing`);
        continue;
      }
      const next = html.indexOf("data-ex=", start + 8);
      const table = html.slice(start, next < 0 ? undefined : next);
      const known = [...table.matchAll(new RegExp(`data-ex-h="${h}" data-known="(\\d+)"`, "g"))].map((m) => Number(m[1]));
      if (!known.length || known.every((k) => k === 0)) problems.push(`h${h}: ${id} column empty`);
    }
  }
  return problems;
}
