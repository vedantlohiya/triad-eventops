import { Download, Search } from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import { exportChecklistCsv } from '../../lib/exportUtils.ts';
import { ChecklistItem, EventPlanSession } from '../../shared/types.ts';

interface ChecklistTabProps {
  session: EventPlanSession;
  onToggleTask: (sessionId: string, taskId: string) => void;
}

const PHASE_LABELS: Record<ChecklistItem['phase'], string> = {
  pre_event: 'Pre-Event',
  event_day: 'Event Day',
  post_event: 'Post-Event',
};

export const ChecklistTab = memo(function ChecklistTab({ session, onToggleTask }: ChecklistTabProps) {
  const [phaseFilter, setPhaseFilter] = useState<'all' | ChecklistItem['phase']>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const completedSet = useMemo(
    () => new Set(session.completed_task_ids),
    [session.completed_task_ids]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return session.final_draft.checklist.filter((item) => {
      if (phaseFilter !== 'all' && item.phase !== phaseFilter) return false;
      if (
        q &&
        !item.task.toLowerCase().includes(q) &&
        !item.owner_role.toLowerCase().includes(q) &&
        !item.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [session.final_draft.checklist, phaseFilter, searchQuery]);

  const totalTasks = session.final_draft.checklist.length;
  const completedCount = session.final_draft.checklist.filter((t) => completedSet.has(t.id)).length;

  return (
    <div className="space-y-4">
      {/* Compact Filter & Live Counter Toolbar */}
      <div className="bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#1F2937] rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div
            className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#1F2937] rounded-md"
            role="group"
            aria-label="Filter tasks by phase"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'pre_event', label: 'Pre-Event' },
                { id: 'event_day', label: 'Event Day' },
                { id: 'post_event', label: 'Post-Event' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPhaseFilter(opt.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  phaseFilter === opt.id
                    ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
            {completedCount} of {totalTasks} completed
          </span>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-48">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <label htmlFor="workspace-checklist-search" className="sr-only">
              Search checklist
            </label>
            <input
              id="workspace-checklist-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tasks..."
              className="w-full h-7 pl-8 pr-2.5 text-xs bg-white dark:bg-[#0B0F17] border border-[#E5E7EB] dark:border-[#334155] rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#2563EB]"
            />
          </div>

          <button
            type="button"
            onClick={() => exportChecklistCsv(session)}
            className="h-7 inline-flex items-center gap-1 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#334155] hover:bg-slate-50 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
          >
            <Download className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* Interactive Checklist Table */}
      <div className="bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#1F2937] rounded-lg overflow-hidden">
        {filtered.length === 0 ? (
          <p className="px-4 py-6 text-xs text-slate-500 dark:text-slate-400">No matching tasks.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E7EB] dark:border-[#1F2937] bg-[#F9FAFB] dark:bg-[#0F172A] text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <th scope="col" className="py-2.5 pl-4 pr-2 w-10">Done</th>
                  <th scope="col" className="py-2.5 px-3">Task</th>
                  <th scope="col" className="py-2.5 px-3">Phase</th>
                  <th scope="col" className="py-2.5 px-3">Owner</th>
                  <th scope="col" className="py-2.5 px-3">Priority</th>
                  <th scope="col" className="py-2.5 px-4 text-right">Deadline</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#1F2937] text-xs">
                {filtered.map((item) => {
                  const checked = completedSet.has(item.id);
                  const id = `ws-task-${item.id}`;
                  return (
                    <tr
                      key={item.id}
                      className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors ${
                        checked ? 'bg-[#F9FAFB]/60 dark:bg-[#0F172A]/60' : ''
                      }`}
                    >
                      <td className="py-2.5 pl-4 pr-2">
                        <label
                          htmlFor={id}
                          className="inline-flex items-center justify-center w-8 h-8 -m-2 cursor-pointer"
                        >
                          <input
                            id={id}
                            type="checkbox"
                            checked={checked}
                            onChange={() => onToggleTask(session.id, item.id)}
                            className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-[#2563EB] focus:ring-[#2563EB] cursor-pointer"
                            aria-label={`Mark "${item.task}" as ${checked ? 'incomplete' : 'completed'}`}
                          />
                        </label>
                      </td>
                      <td className="py-2.5 px-3 max-w-md">
                        <label
                          htmlFor={id}
                          className={`font-medium cursor-pointer ${
                            checked
                              ? 'line-through text-slate-400 dark:text-slate-500'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {item.task}
                        </label>
                        <span className="ml-2 text-[11px] text-slate-400 dark:text-slate-500">
                          {item.category}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {PHASE_LABELS[item.phase]}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {item.owner_role}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex px-1.5 py-0.5 text-[11px] font-medium rounded border capitalize ${
                            item.priority === 'high'
                              ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-900'
                              : item.priority === 'medium'
                                ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-900'
                                : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-[#E5E7EB] dark:border-slate-700'
                          }`}
                        >
                          {item.priority}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300 text-right whitespace-nowrap">
                        {item.deadline_date}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
});
