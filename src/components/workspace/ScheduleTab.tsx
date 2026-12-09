import { AlertTriangle, Clock, Pencil, RotateCcw } from 'lucide-react';
import { FormEvent, memo, useEffect, useMemo, useState } from 'react';
import { EventPlanSession } from '../../shared/types.ts';
import {
  formatDurationLabel,
  shiftScheduleByStartTime,
  validateSchedule,
} from '../../shared/validators.ts';
import { StatusBadge } from '../StatusBadge.tsx';

interface ScheduleTabProps {
  session: EventPlanSession;
  onUpdateWindowStart: (sessionId: string, newStartTime: string | null) => void;
}

export const ScheduleTab = memo(function ScheduleTab({ session, onUpdateWindowStart }: ScheduleTabProps) {
  const suggestedStart = session.final_draft.event_window_assumption.start_time;
  const currentStart = session.schedule_window_override?.start_time ?? suggestedStart;

  const [editingWindow, setEditingWindow] = useState(false);
  const [draftStartTime, setDraftStartTime] = useState(currentStart);

  useEffect(() => {
    setDraftStartTime(currentStart);
  }, [currentStart, session.id]);

  const { displayedSchedule, overflowedDay, validation } = useMemo(() => {
    const base = session.final_draft.schedule;
    const isShifted = Boolean(
      session.schedule_window_override?.start_time &&
        session.schedule_window_override.start_time !== suggestedStart
    );

    const shifted = isShifted
      ? shiftScheduleByStartTime(base, suggestedStart, session.schedule_window_override!.start_time)
      : { items: base, overflowedDay: false };

    const check = validateSchedule(
      { ...session.final_draft, schedule: shifted.items },
      session.input.eventDate
    );

    return {
      displayedSchedule: shifted.items,
      overflowedDay: shifted.overflowedDay,
      validation: check,
    };
  }, [session, suggestedStart]);

  const overlapActivities = useMemo(() => {
    const set = new Set<string>();
    for (const o of validation.overlaps) {
      set.add(o.first_activity);
      set.add(o.second_activity);
    }
    return set;
  }, [validation.overlaps]);

  const windowStartDisplay = displayedSchedule[0]?.start_time ?? currentStart;
  const windowEndDisplay =
    displayedSchedule[displayedSchedule.length - 1]?.end_time ??
    session.final_draft.event_window_assumption.end_time;

  const handleApplyWindow = (e: FormEvent) => {
    e.preventDefault();
    if (!draftStartTime) return;
    onUpdateWindowStart(session.id, draftStartTime);
    setEditingWindow(false);
  };

  return (
    <div className="space-y-4">
      {/* Compact Toolbar with Editable Start-Time Assumption */}
      <div className="bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#1F2937] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <button
            type="button"
            onClick={() => setEditingWindow((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#E5E7EB] dark:border-[#334155] bg-[#F9FAFB] dark:bg-[#0B0F17] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 font-mono tabular-nums transition-colors"
            title="Edit assumed event start window"
          >
            <Clock className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" strokeWidth={1.75} aria-hidden="true" />
            <span>
              {windowStartDisplay} – {windowEndDisplay}
            </span>
            <span className="text-[11px] font-sans text-slate-500 dark:text-slate-400">· Assumed</span>
            <Pencil className="w-3 h-3 text-slate-400 ml-0.5" strokeWidth={1.75} aria-hidden="true" />
          </button>

          <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {validation.total_items} blocks · {formatDurationLabel(validation.total_duration_minutes)}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          {editingWindow && (
            <form onSubmit={handleApplyWindow} className="inline-flex items-center gap-1.5">
              <label htmlFor="workspace-window-start" className="sr-only">
                Start time
              </label>
              <input
                id="workspace-window-start"
                type="time"
                value={draftStartTime}
                onChange={(e) => setDraftStartTime(e.target.value)}
                className="h-7 px-2 text-xs font-mono tabular-nums bg-white dark:bg-[#0B0F17] border border-[#E5E7EB] dark:border-[#334155] rounded-md text-slate-900 dark:text-slate-100 focus:border-[#2563EB]"
              />
              <button
                type="submit"
                className="h-7 px-2.5 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-md transition-colors"
              >
                Apply
              </button>
              {session.schedule_window_override && (
                <button
                  type="button"
                  onClick={() => {
                    onUpdateWindowStart(session.id, null);
                    setEditingWindow(false);
                  }}
                  className="h-7 px-2 text-xs text-slate-600 dark:text-slate-300 bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#334155] hover:bg-slate-50 dark:hover:bg-slate-800 rounded-md inline-flex items-center gap-1"
                  aria-label="Reset start window"
                >
                  <RotateCcw className="w-3 h-3" strokeWidth={1.75} />
                </button>
              )}
            </form>
          )}

          <StatusBadge
            status={validation.is_valid ? 'valid' : 'invalid'}
            label={validation.is_valid ? 'No Conflicts' : `${validation.errors.length} Conflict(s)`}
          />
        </div>
      </div>

      {overflowedDay && (
        <div className="flex items-center gap-2 px-3.5 py-2.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-md text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>Trailing activities clamped to 23:59 on {session.input.eventDate}.</span>
        </div>
      )}

      {!validation.is_valid && (
        <div
          role="alert"
          className="px-4 py-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-md text-xs text-rose-700 dark:text-rose-300 space-y-1"
        >
          {validation.errors.map((err) => (
            <p key={err}>{err}</p>
          ))}
        </div>
      )}

      {/* High-Density Operational Timeline Table */}
      <div className="bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#1F2937] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5E7EB] dark:border-[#1F2937] bg-[#F9FAFB] dark:bg-[#0F172A] text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <th scope="col" className="py-2.5 px-4">Time Window</th>
                <th scope="col" className="py-2.5 px-4 text-right">Duration</th>
                <th scope="col" className="py-2.5 px-4">Activity</th>
                <th scope="col" className="py-2.5 px-4">Owner / Role</th>
                <th scope="col" className="py-2.5 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#1F2937] text-xs">
              {displayedSchedule.map((item) => {
                const hasConflict =
                  overlapActivities.has(item.activity_name) ||
                  item.event_date !== session.input.eventDate;
                return (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 align-top transition-colors"
                  >
                    <td className="py-3 px-4 font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {item.start_time} – {item.end_time}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300 text-right whitespace-nowrap">
                      {formatDurationLabel(item.duration_minutes)}
                    </td>
                    <td className="py-3 px-4 max-w-lg">
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        {item.activity_name}
                      </p>
                      <p className="text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                        {item.description}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-200 font-medium whitespace-nowrap">
                      {item.responsible_role}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <StatusBadge
                        status={hasConflict ? 'invalid' : 'valid'}
                        label={hasConflict ? 'Conflict' : 'Clear'}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
});
