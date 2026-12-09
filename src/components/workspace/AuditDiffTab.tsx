import { memo, useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTheme } from '../../lib/theme.ts';
import { EventPlanSession } from '../../shared/types.ts';
import { compareDrafts, formatINR } from '../../shared/validators.ts';
import { StatusBadge } from '../StatusBadge.tsx';

interface AuditDiffTabProps {
  session: EventPlanSession;
}

export const AuditDiffTab = memo(function AuditDiffTab({ session }: AuditDiffTabProps) {
  const { chartTheme } = useTheme();
  const draft1 = session.drafts[0];
  const revisedDraft = session.drafts.length > 1 ? session.drafts[session.drafts.length - 1] : null;
  const latestAudit = session.audits[session.audits.length - 1]?.audit;

  const diff = useMemo(() => {
    if (!revisedDraft) return null;
    return compareDrafts(draft1.draft, revisedDraft.draft);
  }, [draft1, revisedDraft]);

  const diffChartData = useMemo(() => {
    if (!diff || !revisedDraft) return [];
    return [
      ...diff.categoryDiffs.map((row) => ({
        category: row.category.length > 22 ? `${row.category.slice(0, 20)}…` : row.category,
        fullCategory: row.category,
        draft1: row.draft1Inr,
        revised: row.finalInr,
      })),
      {
        category: 'Contingency',
        fullCategory: 'Contingency Reserve',
        draft1: Math.round(draft1.draft.contingency.amount_inr),
        revised: Math.round(revisedDraft.draft.contingency.amount_inr),
      },
    ];
  }, [diff, draft1, revisedDraft]);

  return (
    <div className="space-y-4">
      {/* Side-by-Side Draft 1 vs. Revised Draft Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Draft 1 Column */}
        <section className="bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#1F2937] rounded-lg overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#E5E7EB] dark:border-[#1F2937] bg-[#F9FAFB] dark:bg-[#0F172A] flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Draft 1 · Initial
            </h2>
            <StatusBadge
              status={
                draft1.programmatic_validation.is_valid &&
                (draft1.programmatic_validation.domain_benchmarks?.findings.length ?? 0) === 0
                  ? 'valid'
                  : 'needs_revision'
              }
              label={
                draft1.programmatic_validation.is_valid &&
                (draft1.programmatic_validation.domain_benchmarks?.findings.length ?? 0) === 0
                  ? 'Valid'
                  : 'Issues Found'
              }
            />
          </div>
          <dl className="grid grid-cols-3 divide-x divide-[#E5E7EB] dark:divide-[#1F2937] text-xs">
            <div className="p-3.5">
              <dt className="text-[11px] text-slate-500 dark:text-slate-400">Allocated</dt>
              <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                {formatINR(draft1.programmatic_validation.budget_check.calculated_allocated_inr)}
              </dd>
            </div>
            <div className="p-3.5">
              <dt className="text-[11px] text-slate-500 dark:text-slate-400">Schedule</dt>
              <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                {draft1.draft.schedule.length} blocks
              </dd>
            </div>
            <div className="p-3.5">
              <dt className="text-[11px] text-slate-500 dark:text-slate-400">Checklist</dt>
              <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                {draft1.draft.checklist.length} tasks
              </dd>
            </div>
          </dl>
        </section>

        {/* Revised Draft Column */}
        <section className="bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#1F2937] rounded-lg overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#E5E7EB] dark:border-[#1F2937] bg-[#F9FAFB] dark:bg-[#0F172A] flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              {revisedDraft ? `Draft ${revisedDraft.version} · Revised` : 'Final Verified Plan'}
            </h2>
            <StatusBadge status={session.final_status} />
          </div>
          {revisedDraft ? (
            <dl className="grid grid-cols-3 divide-x divide-[#E5E7EB] dark:divide-[#1F2937] text-xs">
              <div className="p-3.5">
                <dt className="text-[11px] text-slate-500 dark:text-slate-400">Allocated</dt>
                <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                  {formatINR(revisedDraft.programmatic_validation.budget_check.calculated_allocated_inr)}
                </dd>
              </div>
              <div className="p-3.5">
                <dt className="text-[11px] text-slate-500 dark:text-slate-400">Schedule</dt>
                <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                  {revisedDraft.draft.schedule.length} blocks
                </dd>
              </div>
              <div className="p-3.5">
                <dt className="text-[11px] text-slate-500 dark:text-slate-400">Checklist</dt>
                <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                  {revisedDraft.draft.checklist.length} tasks
                </dd>
              </div>
            </dl>
          ) : (
            <div className="p-3.5 text-xs text-slate-600 dark:text-slate-300">
              Draft 1 passed independent audit and validation on first pass ({session.revision_count} revisions needed).
            </div>
          )}
        </section>
      </div>

      {/* Grouped Bar Chart: Draft 1 vs Revised Draft INR Comparison */}
      {diff && revisedDraft && diffChartData.length > 0 && (
        <section className="bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#1F2937] rounded-lg p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100 tracking-wide">
              Draft 1 vs. Draft {revisedDraft.version} Category Reallocation
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              Net Delta: {diff.budgetAllocatedDeltaInr >= 0 ? '+' : ''}
              {formatINR(diff.budgetAllocatedDeltaInr)}
            </span>
          </div>

          <div className="h-60 w-full" aria-label="Grouped bar chart comparing Draft 1 and revised draft allocations">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={230}>
              <BarChart
                data={diffChartData}
                margin={{ top: 6, right: 16, left: 6, bottom: 2 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={chartTheme.gridStroke}
                  vertical={false}
                />
                <XAxis
                  dataKey="category"
                  tick={{ fontSize: 11, fill: chartTheme.labelFill }}
                  axisLine={{ stroke: chartTheme.axisStroke }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(val) => formatINR(Number(val))}
                  width={78}
                  tick={{ fontSize: 11, fill: chartTheme.tickFill, fontFamily: 'JetBrains Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: chartTheme.cursorFill }}
                  formatter={(value, name) => [
                    formatINR(Number(value ?? 0)),
                    name === 'draft1' ? 'Draft 1' : `Draft ${revisedDraft.version}`,
                  ]}
                  contentStyle={{
                    backgroundColor: chartTheme.tooltipBg,
                    borderColor: chartTheme.tooltipBorder,
                    color: chartTheme.tooltipText,
                    borderRadius: '6px',
                    fontSize: '11px',
                    fontFamily: 'JetBrains Mono',
                  }}
                  itemStyle={{ color: chartTheme.tooltipText }}
                  labelStyle={{ color: chartTheme.tickFill }}
                />
                <Legend
                  wrapperStyle={{ fontSize: '11px', color: chartTheme.tickFill }}
                  formatter={(value) => (value === 'draft1' ? 'Draft 1' : `Draft ${revisedDraft.version}`)}
                />
                <Bar
                  dataKey="draft1"
                  fill={chartTheme.draft1Bar}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={26}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="revised"
                  fill={chartTheme.finalBar}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={26}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {/* Category & Schedule Diff Table when Revised */}
      {diff && revisedDraft && (
        <section className="bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#1F2937] rounded-lg overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#E5E7EB] dark:border-[#1F2937] bg-[#F9FAFB] dark:bg-[#0F172A] flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100 tracking-wide">
              Budget &amp; Schedule Diff (Draft 1 → Draft {revisedDraft.version})
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
              Contingency Delta: {diff.contingencyDeltaInr >= 0 ? '+' : ''}
              {formatINR(diff.contingencyDeltaInr)}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E7EB] dark:border-[#1F2937] bg-[#F9FAFB] dark:bg-[#0F172A] text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <th scope="col" className="py-2 px-4">Category</th>
                  <th scope="col" className="py-2 px-4 text-right">Draft 1</th>
                  <th scope="col" className="py-2 px-4 text-right">Draft {revisedDraft.version}</th>
                  <th scope="col" className="py-2 px-4 text-right">Delta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#1F2937] text-xs">
                {diff.categoryDiffs.map((row) => (
                  <tr key={row.category} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                      {row.category}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 dark:text-slate-400 text-right">
                      {formatINR(row.draft1Inr)}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 text-right">
                      {formatINR(row.finalInr)}
                    </td>
                    <td
                      className={`py-2.5 px-4 font-mono tabular-nums font-medium text-right ${
                        row.deltaInr > 0
                          ? 'text-amber-700 dark:text-amber-400'
                          : row.deltaInr < 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {row.deltaInr === 0
                        ? '—'
                        : `${row.deltaInr > 0 ? '+' : ''}${formatINR(row.deltaInr)}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {(diff.changedScheduleActivities.length > 0 || diff.addedChecklistTasks.length > 0) && (
            <div className="p-4 border-t border-[#E5E7EB] dark:border-[#1F2937] grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <p className="text-[11px] font-semibold tracking-wide text-slate-500 dark:text-slate-400 mb-1.5">
                  Schedule Changes ({diff.changedScheduleActivities.length})
                </p>
                {diff.changedScheduleActivities.length === 0 ? (
                  <p className="text-slate-400 dark:text-slate-500">No schedule shifts</p>
                ) : (
                  <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                    {diff.changedScheduleActivities.map((c) => (
                      <li key={c.activity_name}>
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {c.activity_name}:
                        </span>{' '}
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {c.draft1Window}
                        </span>{' '}
                        →{' '}
                        <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                          {c.finalWindow}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <p className="text-[11px] font-semibold tracking-wide text-slate-500 dark:text-slate-400 mb-1.5">
                  Added Tasks ({diff.addedChecklistTasks.length})
                </p>
                {diff.addedChecklistTasks.length === 0 ? (
                  <p className="text-slate-400 dark:text-slate-500">No tasks added</p>
                ) : (
                  <ul className="space-y-1 text-slate-700 dark:text-slate-300 list-disc pl-4">
                    {diff.addedChecklistTasks.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Devil's Advocate Audits & Correction Instructions */}
      <section className="space-y-3">
        {session.audits.map((record, auditIdx) => (
          <article
            key={`${record.draft_version}-${record.audited_at}-${auditIdx}`}
            className="bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#1F2937] rounded-lg overflow-hidden"
          >
            <div className="px-4 py-2.5 border-b border-[#E5E7EB] dark:border-[#1F2937] bg-[#F9FAFB] dark:bg-[#0F172A] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs">
                <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                  Devil&apos;s Advocate · Audit {record.draft_version}
                </h3>
                <span className="text-slate-400 dark:text-slate-500 font-mono tabular-nums">
                  {record.audit.issues_found.length} issues · {record.audit.correction_instructions.length} instructions
                </span>
              </div>
              <StatusBadge status={record.audit.audit_status} />
            </div>

            <div className="p-4 grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
              <div>
                <p className="text-[11px] font-semibold tracking-wide text-slate-500 dark:text-slate-400 mb-2">
                  Issues Flagged
                </p>
                {record.audit.issues_found.length === 0 ? (
                  <p className="text-slate-500 dark:text-slate-400">Zero issues flagged.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {record.audit.issues_found.map((issue, idx) => (
                      <li key={idx} className="flex items-start justify-between gap-3 text-slate-700 dark:text-slate-300">
                        <span>{issue.description}</span>
                        <span
                          className={`text-[11px] font-medium capitalize shrink-0 ${
                            issue.severity === 'critical'
                              ? 'text-rose-700 dark:text-rose-400'
                              : issue.severity === 'moderate'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {issue.severity}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <p className="text-[11px] font-semibold tracking-wide text-slate-500 dark:text-slate-400 mb-2">
                  Correction Instructions Sent
                </p>
                {record.audit.correction_instructions.length === 0 ? (
                  <p className="text-slate-500 dark:text-slate-400">No corrections requested.</p>
                ) : (
                  <ol className="list-decimal pl-4 space-y-1.5 text-slate-700 dark:text-slate-300">
                    {record.audit.correction_instructions.map((ci, idx) => (
                      <li key={idx}>
                        <span className="font-medium text-slate-900 dark:text-slate-100 capitalize">
                          [{ci.target_section}]
                        </span>{' '}
                        {ci.instruction}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          </article>
        ))}
      </section>

      {/* Risk Register */}
      {latestAudit && latestAudit.risk_assessment.length > 0 && (
        <section className="bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#1F2937] rounded-lg overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#E5E7EB] dark:border-[#1F2937] bg-[#F9FAFB] dark:bg-[#0F172A]">
            <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100 tracking-wide">
              Risk Register
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E7EB] dark:border-[#1F2937] bg-[#F9FAFB] dark:bg-[#0F172A] text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <th scope="col" className="py-2 px-4">Risk</th>
                  <th scope="col" className="py-2 px-4">Severity</th>
                  <th scope="col" className="py-2 px-4">Impact</th>
                  <th scope="col" className="py-2 px-4">Mitigation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#1F2937] text-xs">
                {latestAudit.risk_assessment.map((r, idx) => (
                  <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 align-top">
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100 max-w-xs">
                      {r.risk}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex px-1.5 py-0.5 text-[11px] font-medium rounded border capitalize ${
                          r.severity === 'high'
                            ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-900'
                            : r.severity === 'medium'
                              ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-900'
                              : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-[#E5E7EB] dark:border-slate-700'
                        }`}
                      >
                        {r.severity}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300 max-w-xs">
                      {r.impact}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700 dark:text-slate-200 max-w-sm">
                      {r.mitigation}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
});
