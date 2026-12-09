import { FolderPlus, Plus, Search } from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import { AgentRole, EventPlanSession, ExecutionEvent } from '../shared/types.ts';

interface AgentLogsPageProps {
  session: EventPlanSession | null;
  liveEvents: ExecutionEvent[];
  isGenerating: boolean;
  onCreateNew: () => void;
  onLoadSample: () => void;
}

function formatTimestamp(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  } catch {
    return iso;
  }
}

export const AgentLogsPage = memo(function AgentLogsPage({
  session,
  liveEvents,
  isGenerating,
  onCreateNew,
  onLoadSample,
}: AgentLogsPageProps) {
  const [agentFilter, setAgentFilter] = useState<'all' | AgentRole>('all');
  const [query, setQuery] = useState('');

  const events = isGenerating ? liveEvents : session?.execution_log ?? liveEvents;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter((evt) => {
      if (agentFilter !== 'all' && evt.agent !== agentFilter) return false;
      if (
        q &&
        !evt.type.toLowerCase().includes(q) &&
        !evt.message.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [events, agentFilter, query]);

  if (events.length === 0) {
    return (
      <div className="bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#1F2937] rounded-lg px-5 py-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <span className="text-sm text-slate-500 dark:text-slate-400">
          No execution logs yet — create a plan or load the sample event to inspect the agent timeline.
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

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
          Agent Logs
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex flex-wrap items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#1F2937] rounded-md"
            role="group"
            aria-label="Filter by agent"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'mastermind', label: 'Mastermind' },
                { id: 'workhorse', label: 'Workhorse' },
                { id: 'advocate', label: "Devil's Advocate" },
                { id: 'validator', label: 'Validator' },
                { id: 'system', label: 'Simulator' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setAgentFilter(opt.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  agentFilter === opt.id
                    ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-52">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <label htmlFor="agent-log-search" className="sr-only">
              Filter logs
            </label>
            <input
              id="agent-log-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter events..."
              className="w-full h-8 pl-8 pr-2.5 text-xs bg-white dark:bg-[#0B0F17] border border-[#E5E7EB] dark:border-[#334155] rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#2563EB]"
            />
          </div>
        </div>
      </div>

      <section className="bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#1F2937] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5E7EB] dark:border-[#1F2937] bg-[#F9FAFB] dark:bg-[#0F172A] text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <th scope="col" className="py-2.5 px-4">Time</th>
                <th scope="col" className="py-2.5 px-4">Event</th>
                <th scope="col" className="py-2.5 px-4">Agent</th>
                <th scope="col" className="py-2.5 px-3 text-right">Draft</th>
                <th scope="col" className="py-2.5 px-4">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#1F2937] text-xs">
              {filtered.map((evt) => (
                <tr key={evt.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {formatTimestamp(evt.timestamp)}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-slate-800 dark:text-slate-100 whitespace-nowrap">
                    {evt.type}
                  </td>
                  <td className="py-2.5 px-4 font-medium text-slate-700 dark:text-slate-200 capitalize whitespace-nowrap">
                    {evt.agent === 'advocate' ? "Devil's Advocate" : evt.agent}
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500 dark:text-slate-400 text-right whitespace-nowrap">
                    {evt.draft_version ? `v${evt.draft_version}` : '—'}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{evt.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
});
