import {
  AlertCircle,
  ChevronRight,
  Clock,
  FolderPlus,
  Plus,
  RotateCcw,
  Square,
  TrendingDown,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { Fragment, memo, useEffect, useMemo, useState } from 'react';
import { BadgeStatus, StatusBadge } from '../components/StatusBadge.tsx';
import { AgentInspectorDrawer } from '../components/workspace/AgentInspectorDrawer.tsx';
import { AuditDiffTab } from '../components/workspace/AuditDiffTab.tsx';
import { BudgetTab } from '../components/workspace/BudgetTab.tsx';
import { ChecklistTab } from '../components/workspace/ChecklistTab.tsx';
import { ScheduleTab } from '../components/workspace/ScheduleTab.tsx';
import { AgentStageId, WorkspaceTab } from '../components/workspace/types.ts';
import {
  EventInput,
  EventPlanSession,
  ExecutionEvent,
  StressTestScenario,
} from '../shared/types.ts';
import { formatINR, formatIndianNumber } from '../shared/validators.ts';

interface EventWorkspacePageProps {
  session: EventPlanSession | null;
  activeTab: WorkspaceTab;
  onChangeTab: (tab: WorkspaceTab) => void;
  liveEvents: ExecutionEvent[];
  liveInput: EventInput | null;
  isGenerating: boolean;
  activeStressScenario: StressTestScenario | null;
  streamError: string | null;
  onCancelGeneration: () => void;
  onRetryPlan?: () => void;
  onCreateNew: () => void;
  onLoadSample: () => void;
  onSimulateDisruption: (scenario: StressTestScenario) => void;
  onToggleTask: (sessionId: string, taskId: string) => void;
  onUpdateWindowStart: (sessionId: string, newStartTime: string | null) => void;
}

interface StagePill {
  id: AgentStageId;
  label: string;
  status: BadgeStatus;
  duration?: string;
}

function formatDurationBetween(startIso?: string, endIso?: string): string | undefined {
  if (!startIso || !endIso) return undefined;
  const ms = new Date(endIso).getTime() - new Date(startIso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return undefined;
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function formatShortTime(iso: string): string {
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

const LiveElapsedTimer = memo(function LiveElapsedTimer({
  resetKey,
}: {
  resetKey: string;
}) {
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    const startedAt = Date.now();
    setElapsedMs(0);
    const interval = window.setInterval(() => {
      setElapsedMs(Date.now() - startedAt);
    }, 100);
    return () => window.clearInterval(interval);
  }, [resetKey]);

  return <>{(elapsedMs / 1000).toFixed(1)}s</>;
});

export const EventWorkspacePage = memo(function EventWorkspacePage({
  session,
  activeTab,
  onChangeTab,
  liveEvents,
  liveInput,
  isGenerating,
  activeStressScenario,
  streamError,
  onCancelGeneration,
  onRetryPlan,
  onCreateNew,
  onLoadSample,
  onSimulateDisruption,
  onToggleTask,
  onUpdateWindowStart,
}: EventWorkspacePageProps) {
  const [inspectedStage, setInspectedStage] = useState<AgentStageId | null>(null);
  const [dismissedImpactId, setDismissedImpactId] = useState<string | null>(null);

  useEffect(() => {
    if (session?.last_stress_test?.id) {
      setDismissedImpactId(null);
    }
  }, [session?.last_stress_test?.id]);

  const timerKey = `${activeStressScenario ?? 'plan'}-${liveInput?.eventDate ?? ''}-${liveInput?.totalBudgetInr ?? ''}`;

  const events = isGenerating ? liveEvents : session?.execution_log ?? liveEvents;
  const headerInput = isGenerating && liveInput ? liveInput : session?.input ?? liveInput;

  const stages = useMemo<StagePill[]>(() => {
    const findFirst = (type: string, draftVersion?: number) =>
      events.find(
        (e) => e.type === type && (draftVersion === undefined || e.draft_version === draftVersion)
      );

    const findLast = (type: string, draftVersion?: number) =>
      [...events]
        .reverse()
        .find(
          (e) => e.type === type && (draftVersion === undefined || e.draft_version === draftVersion)
        );

    const derive = (
      startEvt?: ExecutionEvent,
      endEvt?: ExecutionEvent,
      completedStatus: BadgeStatus = 'completed'
    ): { status: BadgeStatus; duration?: string } => {
      if (endEvt) {
        return {
          status: completedStatus,
          duration: formatDurationBetween(startEvt?.timestamp, endEvt.timestamp),
        };
      }
      if (startEvt && isGenerating) {
        return { status: 'running' };
      }
      if (startEvt) {
        return { status: 'invalid' };
      }
      return { status: 'idle' };
    };

    const mmStart = findFirst('mastermind_started');
    const mmEnd = findLast('mastermind_completed');
    const wh1Start = findFirst('workhorse_draft_started', 1);
    const wh1End = findLast('workhorse_draft_completed', 1);
    const advStart = findLast('advocate_audit_started');
    const advEnd = findLast('advocate_audit_completed');
    const wh2Start = findFirst('workhorse_revision_started', 2);
    const wh2End = findLast('workhorse_revision_completed', 2);
    const wh3Start = findFirst('workhorse_revision_started', 3);
    const wh3End = findLast('workhorse_revision_completed', 3);
    const valEnd = findLast('validation_completed');

    const latestAuditRecord = session?.audits[session.audits.length - 1];
    const advocateCompletedStatus: BadgeStatus =
      latestAuditRecord?.audit.audit_status === 'needs_revision'
        ? 'needs_revision'
        : latestAuditRecord?.audit.audit_status === 'rejected'
          ? 'rejected'
          : 'completed';

    const pills: StagePill[] = [
      { id: 'mastermind', label: 'Mastermind', ...derive(mmStart, mmEnd) },
      { id: 'workhorse_v1', label: 'Workhorse v1', ...derive(wh1Start, wh1End) },
      {
        id: 'advocate',
        label: "Devil's Advocate",
        ...derive(
          advStart,
          advEnd && (!advStart || advEnd.timestamp >= advStart.timestamp) ? advEnd : undefined,
          advocateCompletedStatus
        ),
      },
    ];

    if (wh2Start || wh2End || (session && session.drafts.length >= 2)) {
      pills.push({ id: 'workhorse_v2', label: 'Workhorse v2', ...derive(wh2Start, wh2End) });
    }

    if (wh3Start || wh3End || (session && session.drafts.length >= 3)) {
      pills.push({
        id: 'workhorse_v3',
        label: `Workhorse v${Math.max(3, session?.drafts.length ?? 3)}`,
        ...derive(wh3Start, wh3End),
      });
    }

    pills.push({
      id: 'validated',
      label: 'Validated',
      status: isGenerating
        ? 'idle'
        : valEnd
          ? session?.final_status ?? 'valid'
          : session?.final_status ?? 'idle',
      duration: !isGenerating && valEnd ? formatShortTime(valEnd.timestamp) : undefined,
    });

    return pills;
  }, [events, isGenerating, session]);

  const activeInspectedStageMeta = stages.find((s) => s.id === inspectedStage);
  const stressImpact =
    session?.last_stress_test && session.last_stress_test.id !== dismissedImpactId
      ? session.last_stress_test
      : null;

  if (!headerInput && !session && !isGenerating) {
    return (
      <div className="bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#1F2937] rounded-lg px-5 py-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <span className="text-sm text-slate-500 dark:text-slate-400">
          No active event workspace — generate a live plan or load the sample event to inspect all charts.
        </span>
        <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={onLoadSample}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#334155] hover:bg-slate-50 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
          >
            <FolderPlus className="w-3.5 h-3.5 shrink-0 text-[#2563EB] dark:text-[#3B82F6]" strokeWidth={1.75} aria-hidden="true" />
            <span>Load Sample Plan</span>
          </button>
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-md transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
            <span>New Event</span>
          </button>
        </div>
      </div>
    );
  }

  const tabs: Array<{ id: WorkspaceTab; label: string; count?: string }> = session
    ? [
        { id: 'schedule', label: 'Schedule', count: String(session.final_draft.schedule.length) },
        {
          id: 'budget',
          label: 'Budget & Charts',
          count: `${session.final_validation.budget_check.utilization_percent}%`,
        },
        {
          id: 'checklist',
          label: 'Checklist',
          count: `${session.completed_task_ids.length}/${session.final_draft.checklist.length}`,
        },
        {
          id: 'audit',
          label: 'Audit & Revision Diff',
          count: `${session.drafts.length}v`,
        },
      ]
    : [];

  return (
    <div className="space-y-4">
      {/* Sticky Operational Header */}
      <section className="bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#1F2937] rounded-lg sticky top-14 z-20 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        {/* Top Metadata Row */}
        <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] dark:border-[#1F2937]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
            <h1 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
              {headerInput?.eventType}
            </h1>
            {headerInput && (
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                <span>{headerInput.eventDate}</span>
                <span aria-hidden="true">·</span>
                <span>{formatIndianNumber(headerInput.guestCount)} guests</span>
                <span aria-hidden="true">·</span>
                <span className="text-slate-800 dark:text-slate-100 font-medium">
                  {formatINR(headerInput.totalBudgetInr)}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isGenerating ? (
              <>
                <StatusBadge
                  status="running"
                  label={
                    activeStressScenario === 'budget_cut_20'
                      ? 'Simulating -20% Cut'
                      : activeStressScenario === 'guest_surge_30'
                        ? 'Simulating +30% Surge'
                        : activeStressScenario === 'venue_delay_90'
                          ? 'Simulating -90m Delay'
                          : 'Orchestrating'
                  }
                />
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  <LiveElapsedTimer resetKey={timerKey} />
                </span>
                <button
                  type="button"
                  onClick={onCancelGeneration}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-rose-700 dark:text-rose-300 bg-white dark:bg-[#111827] border border-rose-200 dark:border-rose-900 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-md transition-colors whitespace-nowrap"
                >
                  <Square className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
                  <span>Stop</span>
                </button>
              </>
            ) : (
              session && <StatusBadge status={session.final_status} />
            )}
          </div>
        </div>

        {/* Interactive Agent Execution Strip */}
        <div
          className="px-4 py-2 bg-[#F9FAFB]/80 dark:bg-[#0F172A]/80 flex items-center gap-1.5 overflow-x-auto border-b border-[#E5E7EB] dark:border-[#1F2937]"
          aria-label="Agent execution milestones"
        >
          {stages.map((stage, index) => (
            <Fragment key={stage.id}>
              {index > 0 && (
                <ChevronRight
                  className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 shrink-0"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              )}
              <button
                type="button"
                onClick={() => setInspectedStage(stage.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                  inspectedStage === stage.id
                    ? 'bg-white dark:bg-[#1E293B] border-[#2563EB] text-slate-950 dark:text-white'
                    : 'bg-white dark:bg-[#111827] border-[#E5E7EB] dark:border-[#334155] hover:border-slate-300 dark:hover:border-slate-500 text-slate-700 dark:text-slate-200'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    stage.status === 'completed' ||
                    stage.status === 'approved' ||
                    stage.status === 'valid'
                      ? 'bg-emerald-500'
                      : stage.status === 'running'
                        ? 'bg-[#2563EB]'
                        : stage.status === 'needs_revision' ||
                            stage.status === 'needs_attention'
                          ? 'bg-amber-500'
                          : stage.status === 'rejected' ||
                              stage.status === 'unresolved' ||
                              stage.status === 'invalid'
                            ? 'bg-rose-500'
                            : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                  aria-hidden="true"
                />
                <span className="font-medium">{stage.label}</span>
                {stage.duration && (
                  <span className="font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
                    {stage.duration}
                  </span>
                )}
              </button>
            </Fragment>
          ))}
        </div>

        {/* Compact Live Stress-Test Simulator Toolbar */}
        {session && (
          <div className="px-4 py-2 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#111827] rounded-b-lg">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <Zap className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Simulate Disruption</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Simulate Disruption">
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => onSimulateDisruption('budget_cut_20')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-[#F9FAFB] dark:bg-[#0B0F17] hover:bg-slate-100 dark:hover:bg-slate-800 border border-[#E5E7EB] dark:border-[#334155] disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap"
              >
                <TrendingDown className="w-3 h-3 text-rose-600 dark:text-rose-400 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>-20% Budget Cut</span>
              </button>

              <button
                type="button"
                disabled={isGenerating}
                onClick={() => onSimulateDisruption('guest_surge_30')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-[#F9FAFB] dark:bg-[#0B0F17] hover:bg-slate-100 dark:hover:bg-slate-800 border border-[#E5E7EB] dark:border-[#334155] disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap"
              >
                <Users className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>+30% Guest Surge</span>
              </button>

              <button
                type="button"
                disabled={isGenerating}
                onClick={() => onSimulateDisruption('venue_delay_90')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-[#F9FAFB] dark:bg-[#0B0F17] hover:bg-slate-100 dark:hover:bg-slate-800 border border-[#E5E7EB] dark:border-[#334155] disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap"
              >
                <Clock className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>-90 Min Venue Delay</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {streamError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-md text-xs text-rose-700 dark:text-rose-300"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>{streamError}</span>
          </div>
          {onRetryPlan && !isGenerating && (
            <button
              type="button"
              onClick={onRetryPlan}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-rose-800 dark:text-rose-200 bg-white dark:bg-[#111827] border border-rose-200 dark:border-rose-800 hover:bg-rose-100 dark:hover:bg-rose-950 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}

      {/* Stress-Test Impact & Trade-off Summary Banner */}
      {!isGenerating && stressImpact && (
        <section
          aria-label="Disruption Impact and Trade-off Summary"
          className="bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#1F2937] rounded-lg overflow-hidden"
        >
          <div className="px-4 py-2.5 border-b border-[#E5E7EB] dark:border-[#1F2937] bg-[#F9FAFB] dark:bg-[#0F172A] flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Impact &amp; Trade-off Summary · {stressImpact.label}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                {stressImpact.before_constraint} → {stressImpact.after_constraint}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <StatusBadge
                status={stressImpact.final_status}
                label={stressImpact.resolved ? 'Recovered & Validated' : 'Action Needed'}
              />
              <button
                type="button"
                onClick={() => setDismissedImpactId(stressImpact.id)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
                aria-label="Dismiss impact summary"
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            </div>
          </div>

          <div className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
            <div className="lg:col-span-5 space-y-1.5">
              <p className="text-[11px] font-semibold tracking-wide text-slate-500 dark:text-slate-400">
                Operational Trade-offs
              </p>
              <ul className="space-y-1 text-slate-700 dark:text-slate-300 list-disc pl-4">
                {stressImpact.trade_offs.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-4 space-y-1.5">
              <p className="text-[11px] font-semibold tracking-wide text-slate-500 dark:text-slate-400">
                Budget Adjustments ({stressImpact.categories_trimmed.length})
              </p>
              {stressImpact.categories_trimmed.length === 0 ? (
                <p className="text-slate-400 dark:text-slate-500">Allocations unchanged</p>
              ) : (
                <ul className="space-y-1 font-mono text-[11px] tabular-nums">
                  {stressImpact.categories_trimmed.slice(0, 5).map((cat) => (
                    <li key={cat.category} className="flex items-center justify-between gap-2">
                      <span className="font-sans text-slate-700 dark:text-slate-200 truncate">
                        {cat.category}
                      </span>
                      <span
                        className={
                          cat.delta_inr < 0
                            ? 'text-rose-700 dark:text-rose-400 font-medium shrink-0'
                            : 'text-emerald-700 dark:text-emerald-400 font-medium shrink-0'
                        }
                      >
                        {cat.delta_inr > 0 ? '+' : ''}
                        {formatINR(cat.delta_inr)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="lg:col-span-3 space-y-1.5">
              <p className="text-[11px] font-semibold tracking-wide text-slate-500 dark:text-slate-400">
                Rescheduled ({stressImpact.schedule_changes.length})
              </p>
              {stressImpact.schedule_changes.length === 0 ? (
                <p className="text-slate-400 dark:text-slate-500">Timeline unchanged</p>
              ) : (
                <ul className="space-y-1 text-[11px]">
                  {stressImpact.schedule_changes.slice(0, 4).map((sc) => (
                    <li key={sc.activity_name} className="text-slate-700 dark:text-slate-300 truncate">
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {sc.activity_name}
                      </span>{' '}
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {sc.after_window}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Live Streaming Feed During Active Orchestration / Stress Test */}
      {isGenerating && (
        <section
          aria-live="polite"
          className="bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#1F2937] rounded-lg overflow-hidden"
        >
          <div className="px-4 py-2.5 border-b border-[#E5E7EB] dark:border-[#1F2937] bg-[#F9FAFB] dark:bg-[#0F172A] flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 tracking-wide">
              {activeStressScenario ? 'Live Stress-Test Recovery Stream' : 'Live Pipeline Stream'}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {liveEvents.length} events · <LiveElapsedTimer resetKey={timerKey} />
            </span>
          </div>
          <ul className="divide-y divide-[#E5E7EB] dark:divide-[#1F2937] text-xs">
            {liveEvents.length === 0 ? (
              <li className="px-4 py-3 text-slate-500 dark:text-slate-400">
                Connecting to orchestration stream...
              </li>
            ) : (
              liveEvents.map((evt) => (
                <li key={evt.id} className="px-4 py-2.5 flex items-baseline gap-3">
                  <span className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                    {formatShortTime(evt.timestamp)}
                  </span>
                  <span className="font-mono text-[11px] text-slate-700 dark:text-slate-200 shrink-0">
                    {evt.type}
                  </span>
                  <span className="text-slate-600 dark:text-slate-300">{evt.message}</span>
                </li>
              ))
            )}
          </ul>
        </section>
      )}

      {/* Segmented Sub-Tabs & Active Panel */}
      {!isGenerating && session && (
        <>
          <div
            role="tablist"
            aria-label="Event Workspace Sections"
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#1F2937] rounded-lg"
          >
            {tabs.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  id={`workspace-tab-${tab.id}`}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  aria-controls={`workspace-panel-${tab.id}`}
                  onClick={() => onChangeTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    selected
                      ? 'bg-white dark:bg-[#1E293B] text-slate-950 dark:text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.count && (
                    <span className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div
            id={`workspace-panel-${activeTab}`}
            role="tabpanel"
            aria-labelledby={`workspace-tab-${activeTab}`}
          >
            {activeTab === 'schedule' && (
              <ScheduleTab session={session} onUpdateWindowStart={onUpdateWindowStart} />
            )}
            {activeTab === 'budget' && <BudgetTab session={session} />}
            {activeTab === 'checklist' && (
              <ChecklistTab session={session} onToggleTask={onToggleTask} />
            )}
            {activeTab === 'audit' && <AuditDiffTab session={session} />}
          </div>
        </>
      )}

      {/* Slide-Over Agent Inspector Drawer (mounted on demand) */}
      {inspectedStage && (
        <AgentInspectorDrawer
          stageId={inspectedStage}
          onClose={() => setInspectedStage(null)}
          session={session}
          events={events}
          stageStatus={activeInspectedStageMeta?.status ?? 'idle'}
          stageDuration={activeInspectedStageMeta?.duration}
        />
      )}
    </div>
  );
});
