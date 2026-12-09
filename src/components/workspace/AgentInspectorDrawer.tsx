import { Code2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { EventPlanSession, ExecutionEvent } from '../../shared/types.ts';
import { formatINR } from '../../shared/validators.ts';
import { BadgeStatus, StatusBadge } from '../StatusBadge.tsx';
import { AgentStageId } from './types.ts';

interface AgentInspectorDrawerProps {
  stageId: AgentStageId | null;
  onClose: () => void;
  session: EventPlanSession | null;
  events: ExecutionEvent[];
  stageStatus: BadgeStatus;
  stageDuration?: string;
}

const STAGE_META: Record<AgentStageId, { title: string; subtitle: string }> = {
  mastermind: { title: 'Mastermind', subtitle: 'Chief Planning Officer' },
  workhorse_v1: { title: 'Workhorse v1', subtitle: 'Initial Execution Draft' },
  advocate: { title: "Devil's Advocate", subtitle: 'Independent Quality & Risk Audit' },
  workhorse_v2: { title: 'Workhorse v2', subtitle: 'Feedback-Revised Draft' },
  workhorse_v3: { title: 'Workhorse v3', subtitle: 'Second Revision Draft' },
  validated: { title: 'Programmatic Gate', subtitle: 'Budget & Schedule Validation' },
};

function formatClock(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  } catch {
    return iso;
  }
}

export function AgentInspectorDrawer({
  stageId,
  onClose,
  session,
  events,
  stageStatus,
  stageDuration,
}: AgentInspectorDrawerProps) {
  const [showRawJson, setShowRawJson] = useState(false);

  useEffect(() => {
    setShowRawJson(false);
  }, [stageId]);

  useEffect(() => {
    if (!stageId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stageId, onClose]);

  if (!stageId) return null;

  const meta = STAGE_META[stageId];

  const stageEvents = events.filter((e) => {
    if (stageId === 'mastermind') return e.agent === 'mastermind';
    if (stageId === 'workhorse_v1') return e.agent === 'workhorse' && (e.draft_version === 1 || e.type.includes('draft'));
    if (stageId === 'workhorse_v2') return e.agent === 'workhorse' && e.draft_version === 2;
    if (stageId === 'workhorse_v3') return e.agent === 'workhorse' && e.draft_version === 3;
    if (stageId === 'advocate') return e.agent === 'advocate';
    if (stageId === 'validated') return e.agent === 'validator';
    return false;
  });

  const rawPayload = (() => {
    if (!session) return stageEvents;
    if (stageId === 'mastermind') return session.mastermind;
    if (stageId === 'workhorse_v1') return session.drafts[0] ?? null;
    if (stageId === 'workhorse_v2') return session.drafts[1] ?? null;
    if (stageId === 'workhorse_v3') return session.drafts[2] ?? null;
    if (stageId === 'advocate') return session.audits;
    if (stageId === 'validated') return session.final_validation;
    return null;
  })();

  const draftForStage =
    stageId === 'workhorse_v1'
      ? session?.drafts[0]
      : stageId === 'workhorse_v2'
        ? session?.drafts[1]
        : stageId === 'workhorse_v3'
          ? session?.drafts[2]
          : null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`${meta.title} execution inspector`}
    >
      <div className="fixed inset-0 bg-slate-950/40" onClick={onClose} aria-hidden="true" />

      <div className="relative z-10 w-full max-w-lg bg-white dark:bg-[#111827] border-l border-[#E5E7EB] dark:border-[#1F2937] h-full flex flex-col shadow-xl">
        {/* Drawer Header */}
        <div className="px-5 py-3.5 border-b border-[#E5E7EB] dark:border-[#1F2937] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {meta.title}
              </h2>
              <StatusBadge status={stageStatus} />
              {stageDuration && (
                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {stageDuration}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{meta.subtitle}</p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowRawJson((prev) => !prev)}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border transition-colors ${
                showRawJson
                  ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-600'
                  : 'bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-300 border-[#E5E7EB] dark:border-[#334155] hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Code2 className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
              <span>JSON</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 rounded-md"
              aria-label="Close inspector"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {showRawJson ? (
            <pre className="p-3.5 bg-[#F9FAFB] dark:bg-[#0B0F17] border border-[#E5E7EB] dark:border-[#1F2937] rounded-md font-mono text-[11px] text-slate-800 dark:text-slate-200 overflow-x-auto leading-relaxed">
              {JSON.stringify(rawPayload, null, 2)}
            </pre>
          ) : (
            <>
              {stageId === 'mastermind' && session && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 bg-[#F9FAFB] dark:bg-[#0B0F17] border border-[#E5E7EB] dark:border-[#1F2937] rounded-md">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Scale Tier</p>
                      <p className="font-medium text-slate-900 dark:text-slate-100 capitalize mt-0.5">
                        {session.mastermind.event_analysis.scale_tier.replace('_', ' ')}
                      </p>
                    </div>
                    <div className="p-3 bg-[#F9FAFB] dark:bg-[#0B0F17] border border-[#E5E7EB] dark:border-[#1F2937] rounded-md">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Suggested Window</p>
                      <p className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                        {session.mastermind.planning_strategy.suggested_event_window.start_time} –{' '}
                        {session.mastermind.planning_strategy.suggested_event_window.end_time}
                      </p>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-[11px] font-semibold tracking-wide text-slate-500 dark:text-slate-400 mb-2">
                      Delegated Tasks ({session.mastermind.assigned_tasks.length})
                    </h3>
                    <ul className="divide-y divide-[#E5E7EB] dark:divide-[#1F2937] border border-[#E5E7EB] dark:border-[#1F2937] rounded-md">
                      {session.mastermind.assigned_tasks.map((task) => (
                        <li key={task.id} className="px-3 py-2 flex items-start justify-between gap-3">
                          <div>
                            <p className="font-medium text-slate-900 dark:text-slate-100">
                              {task.task_title}
                            </p>
                            <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                              {task.owner_role} · {task.category}
                            </p>
                          </div>
                          <span className="capitalize text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
                            {task.priority}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {draftForStage && (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="p-3 bg-[#F9FAFB] dark:bg-[#0B0F17] border border-[#E5E7EB] dark:border-[#1F2937] rounded-md">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Allocated</p>
                      <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                        {formatINR(draftForStage.programmatic_validation.budget_check.calculated_allocated_inr)}
                      </p>
                    </div>
                    <div className="p-3 bg-[#F9FAFB] dark:bg-[#0B0F17] border border-[#E5E7EB] dark:border-[#1F2937] rounded-md">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Schedule</p>
                      <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                        {draftForStage.draft.schedule.length} blocks
                      </p>
                    </div>
                    <div className="p-3 bg-[#F9FAFB] dark:bg-[#0B0F17] border border-[#E5E7EB] dark:border-[#1F2937] rounded-md">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Checklist</p>
                      <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                        {draftForStage.draft.checklist.length} tasks
                      </p>
                    </div>
                  </div>

                  {draftForStage.programmatic_validation.critical_errors.length > 0 && (
                    <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-md text-rose-700 dark:text-rose-300 space-y-1">
                      <p className="font-semibold">Programmatic Errors on Draft {draftForStage.version}</p>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {draftForStage.programmatic_validation.critical_errors.map((err) => (
                          <li key={err}>{err}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {stageId === 'advocate' && session && (
                <div className="space-y-4">
                  {session.audits.map((auditRecord, auditIdx) => (
                    <div
                      key={`${auditRecord.draft_version}-${auditRecord.audited_at}-${auditIdx}`}
                      className="border border-[#E5E7EB] dark:border-[#1F2937] rounded-md overflow-hidden"
                    >
                      <div className="px-3 py-2 bg-[#F9FAFB] dark:bg-[#0F172A] border-b border-[#E5E7EB] dark:border-[#1F2937] flex items-center justify-between">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          Audit · Draft {auditRecord.draft_version}
                        </span>
                        <StatusBadge status={auditRecord.audit.audit_status} />
                      </div>
                      <div className="p-3 space-y-2.5">
                        {auditRecord.audit.issues_found.length === 0 ? (
                          <p className="text-slate-500 dark:text-slate-400">Zero defects flagged.</p>
                        ) : (
                          <ul className="space-y-1.5">
                            {auditRecord.audit.issues_found.map((issue, idx) => (
                              <li key={idx} className="text-slate-700 dark:text-slate-300">
                                <span className="font-medium capitalize text-slate-900 dark:text-slate-100">
                                  [{issue.severity} · {issue.area}]
                                </span>{' '}
                                {issue.description}
                              </li>
                            ))}
                          </ul>
                        )}

                        {auditRecord.audit.correction_instructions.length > 0 && (
                          <div className="pt-2 border-t border-[#E5E7EB] dark:border-[#1F2937]">
                            <p className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                              Correction Instructions
                            </p>
                            <ol className="list-decimal pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                              {auditRecord.audit.correction_instructions.map((ci, idx) => (
                                <li key={idx}>{ci.instruction}</li>
                              ))}
                            </ol>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {stageId === 'validated' && session && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 bg-[#F9FAFB] dark:bg-[#0B0F17] border border-[#E5E7EB] dark:border-[#1F2937] rounded-md flex items-center justify-between">
                      <span className="text-slate-600 dark:text-slate-300">Budget Check</span>
                      <StatusBadge
                        status={session.final_validation.budget_check.is_valid ? 'valid' : 'invalid'}
                      />
                    </div>
                    <div className="p-3 bg-[#F9FAFB] dark:bg-[#0B0F17] border border-[#E5E7EB] dark:border-[#1F2937] rounded-md flex items-center justify-between">
                      <span className="text-slate-600 dark:text-slate-300">Schedule Check</span>
                      <StatusBadge
                        status={session.final_validation.schedule_check.is_valid ? 'valid' : 'invalid'}
                      />
                    </div>
                  </div>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                    {session.final_status_reason}
                  </p>
                </div>
              )}

              {/* Real Timestamped Execution Events for This Stage */}
              <div>
                <h3 className="text-[11px] font-semibold tracking-wide text-slate-500 dark:text-slate-400 mb-2">
                  Execution Events ({stageEvents.length})
                </h3>
                {stageEvents.length === 0 ? (
                  <p className="text-slate-400 dark:text-slate-500">
                    No events emitted for this stage yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#E5E7EB] dark:divide-[#1F2937] border border-[#E5E7EB] dark:border-[#1F2937] rounded-md">
                    {stageEvents.map((evt) => (
                      <li key={evt.id} className="px-3 py-2.5 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] text-slate-800 dark:text-slate-100">
                            {evt.type}
                          </span>
                          <span className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                            {formatClock(evt.timestamp)}
                          </span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-300">{evt.message}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
