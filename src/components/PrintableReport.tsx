import { memo } from 'react';
import { EventPlanSession } from '../shared/types.ts';
import { formatDurationLabel, formatINR, formatIndianNumber } from '../shared/validators.ts';

interface PrintableReportProps {
  session: EventPlanSession | null;
}

export const PrintableReport = memo(function PrintableReport({ session }: PrintableReportProps) {
  if (!session) return null;

  const { budget_check, schedule_check } = session.final_validation;
  const latestAudit = session.audits[session.audits.length - 1]?.audit;
  const completedSet = new Set(session.completed_task_ids);
  const perGuestAllocated = Math.round(
    budget_check.calculated_allocated_inr / session.input.guestCount
  );

  return (
    <div className="hidden print-only p-8 max-w-4xl mx-auto text-slate-900 bg-white space-y-6">
      {/* Runbook Header */}
      <header className="border-b-2 border-slate-900 pb-4 flex items-start justify-between gap-6">
        <div>
          <p className="text-[11px] font-semibold tracking-widest uppercase text-slate-500">
            TRIAD — Event Operations Runbook
          </p>
          <h1 className="text-2xl font-bold mt-1">
            {session.input.eventType}
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            Window Assumption: {session.final_draft.event_window_assumption.start_time} –{' '}
            {session.final_draft.event_window_assumption.end_time}
          </p>
        </div>
        <div className="text-right text-xs font-mono tabular-nums space-y-0.5">
          <p>Date: {session.input.eventDate}</p>
          <p>Guests: {formatIndianNumber(session.input.guestCount)}</p>
          <p>Max Budget: {formatINR(session.input.totalBudgetInr)}</p>
          <p>Allocated / Guest: {formatINR(perGuestAllocated)}</p>
        </div>
      </header>

      {/* Audit & Validation Status */}
      <section className="print-break-inside-avoid">
        <h2 className="text-xs font-bold uppercase tracking-wider border-b border-slate-300 pb-1 mb-2">
          1. Audit &amp; Validation Status
        </h2>
        <div className="grid grid-cols-4 gap-3 text-xs mb-2">
          <div className="border border-slate-200 p-2">
            <p className="text-[10px] text-slate-500 uppercase">Final Verdict</p>
            <p className="font-semibold capitalize mt-0.5">
              {session.final_status.replace('_', ' ')}
            </p>
          </div>
          <div className="border border-slate-200 p-2">
            <p className="text-[10px] text-slate-500 uppercase">Budget Gate</p>
            <p className="font-semibold mt-0.5">{budget_check.is_valid ? 'Verified' : 'Failed'}</p>
          </div>
          <div className="border border-slate-200 p-2">
            <p className="text-[10px] text-slate-500 uppercase">Schedule Gate</p>
            <p className="font-semibold mt-0.5">{schedule_check.is_valid ? 'Clear' : 'Conflicts'}</p>
          </div>
          <div className="border border-slate-200 p-2">
            <p className="text-[10px] text-slate-500 uppercase">Draft Versions</p>
            <p className="font-mono font-semibold mt-0.5">
              {session.drafts.length} ({session.revision_count} rev)
            </p>
          </div>
        </div>
        <p className="text-xs text-slate-700">{session.final_status_reason}</p>
      </section>

      {/* Stress-Test Impact Summary if executed */}
      {session.last_stress_test && (
        <section className="print-break-inside-avoid">
          <h2 className="text-xs font-bold uppercase tracking-wider border-b border-slate-300 pb-1 mb-2">
            Stress-Test Recovery ({session.last_stress_test.label})
          </h2>
          <p className="text-xs text-slate-700 mb-1.5">
            Constraint Shift: {session.last_stress_test.before_constraint} →{' '}
            {session.last_stress_test.after_constraint}
          </p>
          <ul className="list-disc pl-4 space-y-0.5 text-xs text-slate-700">
            {session.last_stress_test.trade_offs.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </section>
      )}

      {/* INR Budget Table */}
      <section className="print-break-inside-avoid">
        <h2 className="text-xs font-bold uppercase tracking-wider border-b border-slate-300 pb-1 mb-2">
          2. INR Budget Table (Planning Estimates)
        </h2>
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-300 text-left">
              <th className="py-1.5">Category</th>
              <th className="py-1.5">Rationale</th>
              <th className="py-1.5 text-right">Share</th>
              <th className="py-1.5 text-right">Estimate (INR)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {session.final_draft.budget_breakdown.map((item) => {
              const share =
                budget_check.max_budget_inr > 0
                  ? ((Math.round(item.allocated_inr) / budget_check.max_budget_inr) * 100).toFixed(1)
                  : '0.0';
              return (
                <tr key={item.category}>
                  <td className="py-1.5 font-medium">{item.category}</td>
                  <td className="py-1.5 text-slate-600">{item.rationale}</td>
                  <td className="py-1.5 text-right font-mono tabular-nums">{share}%</td>
                  <td className="py-1.5 text-right font-mono tabular-nums">
                    {formatINR(item.allocated_inr)}
                  </td>
                </tr>
              );
            })}
            <tr>
              <td className="py-1.5 font-medium">Contingency Reserve</td>
              <td className="py-1.5 text-slate-600">{session.final_draft.contingency.purpose}</td>
              <td className="py-1.5 text-right font-mono tabular-nums">
                {budget_check.max_budget_inr > 0
                  ? ((budget_check.contingency_inr / budget_check.max_budget_inr) * 100).toFixed(1)
                  : '0.0'}
                %
              </td>
              <td className="py-1.5 text-right font-mono tabular-nums">
                {formatINR(budget_check.contingency_inr)}
              </td>
            </tr>
          </tbody>
          <tfoot className="border-t-2 border-slate-400 font-semibold">
            <tr>
              <td colSpan={2} className="py-1.5">Total Allocated</td>
              <td className="py-1.5 text-right font-mono tabular-nums">
                {budget_check.utilization_percent}%
              </td>
              <td className="py-1.5 text-right font-mono tabular-nums">
                {formatINR(budget_check.calculated_allocated_inr)}
              </td>
            </tr>
            <tr>
              <td colSpan={3} className="py-1.5">Remaining Buffer</td>
              <td className="py-1.5 text-right font-mono tabular-nums">
                {formatINR(budget_check.calculated_remaining_inr)}
              </td>
            </tr>
          </tfoot>
        </table>
      </section>

      {/* Run-of-Show Schedule */}
      <section className="print-break-inside-avoid">
        <h2 className="text-xs font-bold uppercase tracking-wider border-b border-slate-300 pb-1 mb-2">
          3. On-Ground Run-of-Show Schedule ({session.input.eventDate})
        </h2>
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-300 text-left">
              <th className="py-1.5">Window</th>
              <th className="py-1.5">Duration</th>
              <th className="py-1.5">Activity &amp; Notes</th>
              <th className="py-1.5">Owner Role</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {session.final_draft.schedule.map((item) => (
              <tr key={item.id}>
                <td className="py-1.5 font-mono tabular-nums whitespace-nowrap">
                  {item.start_time}–{item.end_time}
                </td>
                <td className="py-1.5 font-mono tabular-nums whitespace-nowrap">
                  {formatDurationLabel(item.duration_minutes)}
                </td>
                <td className="py-1.5">
                  <span className="font-medium">{item.activity_name}</span> — {item.description}
                </td>
                <td className="py-1.5 whitespace-nowrap">{item.responsible_role}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Action Checklist */}
      <section className="print-break-inside-avoid">
        <h2 className="text-xs font-bold uppercase tracking-wider border-b border-slate-300 pb-1 mb-2">
          4. Execution Checklist
        </h2>
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-300 text-left">
              <th className="py-1.5 w-8">Done</th>
              <th className="py-1.5">Task</th>
              <th className="py-1.5">Owner Role</th>
              <th className="py-1.5">Priority</th>
              <th className="py-1.5 text-right">Deadline</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {session.final_draft.checklist.map((task) => (
              <tr key={task.id}>
                <td className="py-1.5 font-mono">[{completedSet.has(task.id) ? 'x' : ' '}]</td>
                <td className="py-1.5 font-medium">{task.task}</td>
                <td className="py-1.5 whitespace-nowrap">{task.owner_role}</td>
                <td className="py-1.5 capitalize">{task.priority}</td>
                <td className="py-1.5 text-right font-mono tabular-nums whitespace-nowrap">
                  {task.deadline_date}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Risk Assessment */}
      {latestAudit && latestAudit.risk_assessment.length > 0 && (
        <section className="print-break-inside-avoid">
          <h2 className="text-xs font-bold uppercase tracking-wider border-b border-slate-300 pb-1 mb-2">
            5. Risk Mitigation Register
          </h2>
          <ul className="space-y-1.5 text-xs">
            {latestAudit.risk_assessment.map((risk, idx) => (
              <li key={idx}>
                <strong>{risk.risk}</strong> ({risk.severity}): {risk.mitigation}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
});
