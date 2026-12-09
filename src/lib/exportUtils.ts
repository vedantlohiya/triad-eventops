import { EventPlanSession } from '../shared/types.ts';
import { formatDurationLabel, formatINR, formatIndianNumber } from '../shared/validators.ts';

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function slugifyFilePart(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function exportSessionJson(session: EventPlanSession): void {
  const { budget_check, schedule_check, domain_benchmarks } = session.final_validation;
  const completedSet = new Set(session.completed_task_ids);
  const latestAudit = session.audits[session.audits.length - 1]?.audit;

  const formattedRunbook = {
    runbook_metadata: {
      platform: 'TRIAD — EventOps Intelligence',
      exported_at: new Date().toISOString(),
      session_id: session.id,
      model_used: session.model_used,
      draft_versions: session.drafts.length,
      revisions_executed: session.revision_count,
    },
    event_summary: {
      event_type: session.input.eventType,
      event_date: session.input.eventDate,
      guest_count: session.input.guestCount,
      guest_count_formatted: formatIndianNumber(session.input.guestCount),
      max_budget_inr: session.input.totalBudgetInr,
      max_budget_formatted: formatINR(session.input.totalBudgetInr),
      event_window_assumption: session.final_draft.event_window_assumption,
    },
    validation_status: {
      final_status: session.final_status,
      reason: session.final_status_reason,
      budget_verified: budget_check.is_valid,
      schedule_verified: schedule_check.is_valid,
      domain_benchmarks: domain_benchmarks ?? null,
    },
    budget_ledger: {
      currency: 'INR',
      disclaimer: 'Planning estimates validated programmatically; not confirmed vendor quotations.',
      summary: {
        max_budget_inr: budget_check.max_budget_inr,
        allocated_inr: budget_check.calculated_allocated_inr,
        contingency_inr: budget_check.contingency_inr,
        remaining_inr: budget_check.calculated_remaining_inr,
        utilization_percent: budget_check.utilization_percent,
        allocated_per_guest_inr: Math.round(
          budget_check.calculated_allocated_inr / session.input.guestCount
        ),
      },
      categories: session.final_draft.budget_breakdown,
      contingency: session.final_draft.contingency,
    },
    schedule: session.final_draft.schedule.map((item) => ({
      ...item,
      duration_label: formatDurationLabel(item.duration_minutes),
    })),
    checklist: session.final_draft.checklist.map((item) => ({
      ...item,
      completed: completedSet.has(item.id),
    })),
    risk_register: latestAudit?.risk_assessment ?? [],
    audit_history: session.audits,
    stress_test_history: session.stress_test_history ?? [],
    raw_session: session,
  };

  const filename = `triad-runbook-${slugifyFilePart(session.input.eventType)}-${session.input.eventDate}.json`;
  triggerDownload(
    filename,
    JSON.stringify(formattedRunbook, null, 2),
    'application/json;charset=utf-8'
  );
}

export function exportBudgetCsv(session: EventPlanSession): void {
  const { budget_check } = session.final_validation;
  const rows: Array<Array<string | number>> = [
    ['Category', 'Planning Estimate (INR)', 'Formatted INR', 'Share of Max Budget (%)', 'Rationale'],
    ...session.final_draft.budget_breakdown.map((item) => {
      const pct =
        budget_check.max_budget_inr > 0
          ? ((Math.round(item.allocated_inr) / budget_check.max_budget_inr) * 100).toFixed(1)
          : '0.0';
      return [
        item.category,
        Math.round(item.allocated_inr),
        formatINR(item.allocated_inr),
        `${pct}%`,
        item.rationale,
      ];
    }),
    [
      'Contingency Reserve',
      budget_check.contingency_inr,
      formatINR(budget_check.contingency_inr),
      `${
        budget_check.max_budget_inr > 0
          ? ((budget_check.contingency_inr / budget_check.max_budget_inr) * 100).toFixed(1)
          : '0.0'
      }%`,
      session.final_draft.contingency.purpose,
    ],
    [
      'Total Allocated (Calculated)',
      budget_check.calculated_allocated_inr,
      formatINR(budget_check.calculated_allocated_inr),
      `${budget_check.utilization_percent}%`,
      'Includes operational categories and contingency reserve (Planning Estimate)',
    ],
    [
      'Remaining Budget',
      budget_check.calculated_remaining_inr,
      formatINR(budget_check.calculated_remaining_inr),
      `${Math.max(0, 100 - budget_check.utilization_percent).toFixed(1)}%`,
      `Maximum Budget Cap: ${formatINR(budget_check.max_budget_inr)}`,
    ],
  ];

  const csv = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\n');
  const filename = `triad-budget-${slugifyFilePart(session.input.eventType)}-${session.input.eventDate}.csv`;
  triggerDownload(filename, csv, 'text/csv;charset=utf-8');
}

export function exportChecklistCsv(session: EventPlanSession): void {
  const completedSet = new Set(session.completed_task_ids);
  const rows: Array<Array<string | number>> = [
    ['ID', 'Status', 'Phase', 'Priority', 'Task', 'Category', 'Owner Role', 'Deadline'],
    ...session.final_draft.checklist.map((item) => [
      item.id,
      completedSet.has(item.id) ? 'Completed' : 'Pending',
      item.phase,
      item.priority,
      item.task,
      item.category,
      item.owner_role,
      item.deadline_date,
    ]),
  ];

  const csv = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\n');
  const filename = `triad-checklist-${slugifyFilePart(session.input.eventType)}-${session.input.eventDate}.csv`;
  triggerDownload(filename, csv, 'text/csv;charset=utf-8');
}
