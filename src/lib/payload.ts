// The report payload shared by the API (/api/report/{mint}) and the server-rendered page (/t/{mint}).
import { evaluate, type Report } from "./scan";
import { walletCoverage, SYNTHETIC_MIN_WALLETS } from "./analysis";
import { operatorForEntity } from "./operators";

export interface ReportOpts { highConfidenceOnly: boolean; includeNonPersons: boolean }

/** Second axis: independent holders. Share of top-40 person wallets inside multi-wallet entities. */
export function holderAxis(report: Report, entities: { members: string[] }[]) {
  const persons = new Set(report.holders.filter((h) => h.kind === "person").map((h) => h.address));
  const multi = entities.filter((e) => e.members.length >= 2);
  const linked = new Set(multi.flatMap((e) => e.members).filter((m) => persons.has(m)));
  const largest = Math.max(0, ...multi.map((e) => e.members.filter((m) => persons.has(m)).length));
  // Independent-looking wallets: persons not in any multi-wallet entity, plus one per entity.
  const independent = persons.size - linked.size + multi.filter((e) => e.members.some((m) => persons.has(m))).length;
  return {
    personWallets: persons.size,
    linkedWallets: linked.size,
    linkedShare: persons.size ? linked.size / persons.size : 0,
    largestEntityWallets: largest,
    independentAtMost: independent,
    synthetic: largest >= SYNTHETIC_MIN_WALLETS,
    coverage: walletCoverage(report),
  };
}

export function reportPayload(report: Report, opts: ReportOpts) {
  const ev = evaluate(report, opts);
  // Raw evidence and behaviour inputs stay server-side; the page and API get derived data.
  const { behaviorInputs: _b, evidence: _e, ...publicReport } = report;
  void _b;
  void _e;
  const groupsUsed = ev.groupsUsed.map((g) => ({ ...g, evidence: { ...g.evidence, accounts: [...new Set(g.evidence.accounts)] } }));
  // Cross-token operator per entity, only with the default options (entity ids match the stored scan's).
  const operators: Record<string, { id: string; otherTokens: number }> = {};
  // Hotfix 8-dic: cross-token operators are under review (engine v1.1), so none are attached.
  if (process.env.OPERATORS_V1 === "1" && !opts.highConfidenceOnly && !opts.includeNonPersons)
    for (const e of ev.entities) {
      const op = operatorForEntity(report.mint, e.id);
      if (op) operators[e.id] = { id: op.id, otherTokens: op.tokens - 1 };
    }
  return { report: publicReport, options: opts, ...ev, groupsUsed, axis: holderAxis(report, ev.entities), operators };
}
export type ReportPayload = ReturnType<typeof reportPayload>;
