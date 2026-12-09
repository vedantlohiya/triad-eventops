import { ArrowUpRight, FolderPlus, Plus, Trash2 } from 'lucide-react';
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
import { BudgetDonutChart, DonutSliceItem } from '../components/charts/BudgetDonutChart.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { useTheme } from '../lib/theme.ts';
import { EventPlanSession } from '../shared/types.ts';
import { formatINR, formatIndianNumber } from '../shared/validators.ts';

interface OverviewPageProps {
  sessions: EventPlanSession[];
  activeSessionId: string | null;
  onCreateNew: () => void;
  onLoadSample: () => void;
  onOpenWorkspace: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => void;
}

export const OverviewPage = memo(function OverviewPage({
  sessions,
  activeSessionId,
  onCreateNew,
  onLoadSample,
  onOpenWorkspace,
  onDeleteSession,
}: OverviewPageProps) {
  const { chartTheme } = useTheme();

  const metrics = useMemo(() => {
    const totalPlans = sessions.length;
    const totalInrManaged = sessions.reduce((sum, s) => sum + s.input.totalBudgetInr, 0);
    const approvedPlans = sessions.filter((s) => s.final_status === 'approved').length;
    return { totalPlans, totalInrManaged, approvedPlans };
  }, [sessions]);

  const portfolioDonutData = useMemo<DonutSliceItem[]>(() => {
    if (sessions.length === 0) return [];
    const grouped = new Map<string, number>();
    for (const s of sessions) {
      grouped.set(s.input.eventType, (grouped.get(s.input.eventType) ?? 0) + s.input.totalBudgetInr);
    }
    const total = Math.max(1, metrics.totalInrManaged);
    return Array.from(grouped.entries()).map(([name, amount], idx) => ({
      name,
      amount,
      sharePercent: Number(((amount / total) * 100).toFixed(1)),
      color: chartTheme.categoryColors[idx % chartTheme.categoryColors.length],
    }));
  }, [sessions, metrics.totalInrManaged, chartTheme.categoryColors]);

  const portfolioBarData = useMemo(() => {
    return sessions.slice(0, 6).map((s, idx) => ({
      label:
        sessions.length > 1
          ? `${s.input.eventType.split(' ')[0]} #${idx + 1}`
          : s.input.eventType,
      cap: s.input.totalBudgetInr,
      allocated: s.final_validation.budget_check.calculated_allocated_inr,
    }));
  }, [sessions]);

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
          Overview
        </h1>
        <div className="flex items-center gap-2">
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

      {/* Real-Data KPI Strip */}
      <section
        aria-label="Portfolio Summary"
        className="bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#1F2937] rounded-lg grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#E5E7EB] dark:divide-[#1F2937]"
      >
        <div className="px-5 py-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Plans</p>
          <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {formatIndianNumber(metrics.totalPlans)}
          </p>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total INR Managed</p>
          <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {formatINR(metrics.totalInrManaged)}
          </p>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Approved Plans</p>
          <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {formatIndianNumber(metrics.approvedPlans)}
          </p>
        </div>
      </section>

      {/* Portfolio Visual Insights (Donut Pie + Cap vs Allocated Bar Comparison) */}
      {sessions.length > 0 && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <section className="xl:col-span-6 bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#1F2937] rounded-lg p-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100 tracking-wide">
                Budget Share by Event Type
              </h2>
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {portfolioDonutData.length} {portfolioDonutData.length === 1 ? 'category' : 'categories'}
              </span>
            </div>

            <BudgetDonutChart
              data={portfolioDonutData}
              centerPrimary={formatINR(metrics.totalInrManaged)}
              centerSecondary={`${metrics.totalPlans} ${metrics.totalPlans === 1 ? 'plan' : 'plans'}`}
              ariaLabel="Portfolio budget share donut chart by event type"
            />
          </section>

          <section className="xl:col-span-6 bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#1F2937] rounded-lg p-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100 tracking-wide">
                Budget Cap vs. Allocated (INR)
              </h2>
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                Latest {portfolioBarData.length}
              </span>
            </div>

            <div className="h-56 w-full" aria-label="Budget cap versus allocated bar chart across plans">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={220}>
                <BarChart
                  data={portfolioBarData}
                  margin={{ top: 6, right: 16, left: 6, bottom: 2 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={chartTheme.gridStroke}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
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
                      name === 'cap' ? 'Budget Cap' : 'Allocated',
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
                    formatter={(value) => (value === 'cap' ? 'Budget Cap' : 'Allocated')}
                  />
                  <Bar
                    dataKey="cap"
                    fill={chartTheme.capBar}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={32}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="allocated"
                    fill={chartTheme.allocatedBar}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={32}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      )}

      {/* Sessions Table */}
      <section
        aria-labelledby="sessions-table-heading"
        className="bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#1F2937] rounded-lg overflow-hidden"
      >
        <div className="px-5 py-3 border-b border-[#E5E7EB] dark:border-[#1F2937] flex items-center justify-between gap-4">
          <h2
            id="sessions-table-heading"
            className="text-xs font-semibold text-slate-900 dark:text-slate-100 tracking-wide"
          >
            Sessions
          </h2>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {sessions.length}
          </span>
        </div>

        {sessions.length === 0 ? (
          <div className="px-5 py-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <span className="text-sm text-slate-500 dark:text-slate-400">
              No event plans yet — create a live AI plan or load a validated Indian Corporate sample to explore all charts.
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
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E7EB] dark:border-[#1F2937] bg-[#F9FAFB] dark:bg-[#0F172A] text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <th scope="col" className="py-2.5 px-5">Event</th>
                  <th scope="col" className="py-2.5 px-4">Date</th>
                  <th scope="col" className="py-2.5 px-4 text-right">Guests</th>
                  <th scope="col" className="py-2.5 px-4 text-right">Budget</th>
                  <th scope="col" className="py-2.5 px-4 text-right">Allocated</th>
                  <th scope="col" className="py-2.5 px-4">Status</th>
                  <th scope="col" className="py-2.5 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#1F2937] text-xs">
                {sessions.map((session) => {
                  const isActive = session.id === activeSessionId;
                  return (
                    <tr
                      key={session.id}
                      onClick={() => onOpenWorkspace(session.id)}
                      className={`cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${
                        isActive ? 'bg-blue-50/40 dark:bg-blue-950/25' : ''
                      }`}
                    >
                      <td className="py-3 px-5 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {session.input.eventType}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {session.input.eventDate}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-200 text-right whitespace-nowrap">
                        {formatIndianNumber(session.input.guestCount)}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-200 text-right whitespace-nowrap">
                        {formatINR(session.input.totalBudgetInr)}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 text-right whitespace-nowrap">
                        {formatINR(session.final_validation.budget_check.calculated_allocated_inr)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusBadge status={session.final_status} />
                      </td>
                      <td
                        className="py-3 px-5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenWorkspace(session.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#334155] hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white rounded-md transition-colors whitespace-nowrap"
                          >
                            <span>Open Workspace</span>
                            <ArrowUpRight className="w-3 h-3 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSession(session.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-md transition-colors"
                            aria-label={`Delete ${session.input.eventType} plan`}
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
});
