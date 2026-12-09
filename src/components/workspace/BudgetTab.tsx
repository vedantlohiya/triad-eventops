import { Download } from 'lucide-react';
import { memo, useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { exportBudgetCsv } from '../../lib/exportUtils.ts';
import { useTheme } from '../../lib/theme.ts';
import { EventPlanSession } from '../../shared/types.ts';
import { formatINR } from '../../shared/validators.ts';
import { BudgetDonutChart, DonutSliceItem } from '../charts/BudgetDonutChart.tsx';
import { StatusBadge } from '../StatusBadge.tsx';

interface BudgetTabProps {
  session: EventPlanSession;
}

export const BudgetTab = memo(function BudgetTab({ session }: BudgetTabProps) {
  const { chartTheme } = useTheme();
  const { budget_check, domain_benchmarks } = session.final_validation;

  const chartData = useMemo<Array<DonutSliceItem & { isContingency: boolean }>>(() => {
    const baseTotal = Math.max(1, budget_check.calculated_allocated_inr);
    return [
      ...session.final_draft.budget_breakdown.map((item, idx) => {
        const amount = Math.round(item.allocated_inr);
        return {
          name: item.category,
          amount,
          sharePercent: Number(((amount / baseTotal) * 100).toFixed(1)),
          color: chartTheme.categoryColors[idx % chartTheme.categoryColors.length],
          isContingency: false,
        };
      }),
      {
        name: 'Contingency Reserve',
        amount: budget_check.contingency_inr,
        sharePercent: Number(((budget_check.contingency_inr / baseTotal) * 100).toFixed(1)),
        color: chartTheme.contingencyColor,
        isContingency: true,
      },
    ];
  }, [
    session.final_draft.budget_breakdown,
    budget_check.calculated_allocated_inr,
    budget_check.contingency_inr,
    chartTheme.categoryColors,
    chartTheme.contingencyColor,
  ]);

  return (
    <div className="space-y-4">
      {/* Validation Errors */}
      {budget_check.errors.length > 0 && (
        <div
          role="alert"
          className="px-4 py-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-md text-xs text-rose-700 dark:text-rose-300 space-y-1"
        >
          {budget_check.errors.map((err) => (
            <p key={err}>{err}</p>
          ))}
        </div>
      )}

      {/* Stripe-Style Financial Summary Bar */}
      <section
        aria-label="Financial Summary"
        className="bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#1F2937] rounded-lg grid grid-cols-2 md:grid-cols-5 divide-y md:divide-y-0 md:divide-x divide-[#E5E7EB] dark:divide-[#1F2937]"
      >
        <div className="px-4 py-3.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Max Cap</p>
          <p className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {formatINR(budget_check.max_budget_inr)}
          </p>
        </div>

        <div className="px-4 py-3.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Allocated</p>
          <p
            className={`text-base font-semibold font-mono tabular-nums mt-1 ${
              budget_check.exceeds_budget
                ? 'text-rose-700 dark:text-rose-400'
                : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {formatINR(budget_check.calculated_allocated_inr)}
          </p>
        </div>

        <div className="px-4 py-3.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Contingency</p>
          <p className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {formatINR(budget_check.contingency_inr)}
          </p>
        </div>

        <div className="px-4 py-3.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Remaining</p>
          <p
            className={`text-base font-semibold font-mono tabular-nums mt-1 ${
              budget_check.calculated_remaining_inr < 0
                ? 'text-rose-700 dark:text-rose-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {formatINR(budget_check.calculated_remaining_inr)}
          </p>
        </div>

        <div className="px-4 py-3.5 col-span-2 md:col-span-1">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Utilization</p>
          <p className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {budget_check.utilization_percent}%
          </p>
        </div>
      </section>

      {/* Side-by-Side Donut Pie Chart & Horizontal Bar Comparison */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <section className="xl:col-span-6 bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#1F2937] rounded-lg p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100 tracking-wide">
              Budget Share Distribution
            </h2>
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {formatINR(Math.round(budget_check.calculated_allocated_inr / session.input.guestCount))} / guest
            </span>
          </div>

          <BudgetDonutChart
            data={chartData}
            centerPrimary={formatINR(budget_check.calculated_allocated_inr)}
            centerSecondary={`${budget_check.utilization_percent}% used`}
            ariaLabel="Budget category share donut pie chart"
          />
        </section>

        <section className="xl:col-span-6 bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#1F2937] rounded-lg p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100 tracking-wide">
              Category Allocation Comparison
            </h2>
            {domain_benchmarks && (
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                F&amp;B {formatINR(domain_benchmarks.actual_catering_per_guest_inr)}/guest · Floor{' '}
                {formatINR(domain_benchmarks.catering_floor_per_guest_inr)}
              </span>
            )}
          </div>

          <div className="h-56 w-full" aria-label="Category allocation horizontal bar chart">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={220}>
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 2, right: 20, left: 8, bottom: 2 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={chartTheme.gridStroke}
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  tickFormatter={(val) => formatINR(Number(val))}
                  tick={{ fontSize: 11, fill: chartTheme.tickFill, fontFamily: 'JetBrains Mono' }}
                  axisLine={{ stroke: chartTheme.axisStroke }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={142}
                  tick={{ fontSize: 11, fill: chartTheme.labelFill }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: chartTheme.cursorFill }}
                  formatter={(value) => [formatINR(Number(value ?? 0)), 'Estimate']}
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
                <Bar dataKey="amount" radius={[0, 4, 4, 0]} barSize={16} isAnimationActive={false}>
                  {chartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Clean Category Allocation Table */}
      <section className="bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#1F2937] rounded-lg overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#E5E7EB] dark:border-[#1F2937] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100 tracking-wide">
              Category Allocations
            </h2>
            <span className="text-[11px] text-slate-400 dark:text-slate-500">
              · Planning Estimates (INR)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <StatusBadge
              status={budget_check.is_valid ? 'valid' : 'invalid'}
              label={budget_check.is_valid ? 'Verified' : 'Mismatch'}
            />
            <button
              type="button"
              onClick={() => exportBudgetCsv(session)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#334155] hover:bg-slate-50 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
            >
              <Download className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
              <span>CSV</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5E7EB] dark:border-[#1F2937] bg-[#F9FAFB] dark:bg-[#0F172A] text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <th scope="col" className="py-2.5 px-4">Category</th>
                <th scope="col" className="py-2.5 px-4">Rationale</th>
                <th scope="col" className="py-2.5 px-4 text-right">Share</th>
                <th scope="col" className="py-2.5 px-4 text-right">Estimate (INR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#1F2937] text-xs">
              {session.final_draft.budget_breakdown.map((item, idx) => {
                const share =
                  budget_check.max_budget_inr > 0
                    ? ((Math.round(item.allocated_inr) / budget_check.max_budget_inr) * 100).toFixed(1)
                    : '0.0';
                const swatch = chartTheme.categoryColors[idx % chartTheme.categoryColors.length];
                return (
                  <tr
                    key={item.category}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="w-2 h-2 rounded-[2px] shrink-0"
                          style={{ backgroundColor: swatch }}
                          aria-hidden="true"
                        />
                        <span>{item.category}</span>
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-slate-500 dark:text-slate-400 max-w-md">
                      {item.rationale}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300 text-right whitespace-nowrap">
                      {share}%
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 text-right whitespace-nowrap">
                      {formatINR(item.allocated_inr)}
                    </td>
                  </tr>
                );
              })}

              <tr className="bg-[#F9FAFB]/70 dark:bg-[#0F172A]/60">
                <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                  <span className="inline-flex items-center gap-2">
                    <span
                      className="w-2 h-2 rounded-[2px] shrink-0"
                      style={{ backgroundColor: chartTheme.contingencyColor }}
                      aria-hidden="true"
                    />
                    <span>Contingency Reserve</span>
                  </span>
                </td>
                <td className="py-2.5 px-4 text-slate-500 dark:text-slate-400 max-w-md">
                  {session.final_draft.contingency.purpose}
                </td>
                <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300 text-right whitespace-nowrap">
                  {budget_check.max_budget_inr > 0
                    ? ((budget_check.contingency_inr / budget_check.max_budget_inr) * 100).toFixed(1)
                    : '0.0'}
                  %
                </td>
                <td className="py-2.5 px-4 font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 text-right whitespace-nowrap">
                  {formatINR(budget_check.contingency_inr)}
                </td>
              </tr>
            </tbody>
            <tfoot className="border-t border-[#E5E7EB] dark:border-[#1F2937] bg-[#F9FAFB] dark:bg-[#0F172A] text-xs font-semibold">
              <tr>
                <td colSpan={2} className="py-2.5 px-4 text-slate-900 dark:text-slate-100">
                  Total Allocated
                </td>
                <td className="py-2.5 px-4 font-mono tabular-nums text-slate-900 dark:text-slate-100 text-right">
                  {budget_check.utilization_percent}%
                </td>
                <td className="py-2.5 px-4 font-mono tabular-nums text-slate-900 dark:text-slate-100 text-right">
                  {formatINR(budget_check.calculated_allocated_inr)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
});
