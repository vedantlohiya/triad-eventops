import { memo, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { useTheme } from '../../lib/theme.ts';
import { formatINR } from '../../shared/validators.ts';

export interface DonutSliceItem {
  name: string;
  amount: number;
  sharePercent: number;
  color: string;
}

interface BudgetDonutChartProps {
  data: DonutSliceItem[];
  centerPrimary: string;
  centerSecondary: string;
  ariaLabel: string;
}

export const BudgetDonutChart = memo(function BudgetDonutChart({
  data,
  centerPrimary,
  centerSecondary,
  ariaLabel,
}: BudgetDonutChartProps) {
  const { chartTheme } = useTheme();
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const activeItem = hoveredIndex !== null ? data[hoveredIndex] : null;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
      {/* Interactive Donut Pie */}
      <div className="sm:col-span-6 relative h-56 w-full" aria-label={ariaLabel}>
        <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={220}>
          <PieChart>
            <Pie
              data={data}
              dataKey="amount"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={58}
              outerRadius={86}
              paddingAngle={2}
              stroke={chartTheme.sliceStroke}
              strokeWidth={2}
              isAnimationActive={false}
              onMouseEnter={(_, idx) => setHoveredIndex(idx)}
              onMouseLeave={() => setHoveredIndex(null)}
            >
              {data.map((entry, idx) => (
                <Cell
                  key={entry.name}
                  fill={entry.color}
                  fillOpacity={hoveredIndex === null || hoveredIndex === idx ? 1 : 0.42}
                />
              ))}
            </Pie>
            <Tooltip
              formatter={(value, name) => {
                const amount = Number(value ?? 0);
                const match = data.find((d) => d.name === name);
                const pct = match ? ` (${match.sharePercent.toFixed(1)}%)` : '';
                return [`${formatINR(amount)}${pct}`, String(name)];
              }}
              contentStyle={{
                backgroundColor: chartTheme.tooltipBg,
                borderColor: chartTheme.tooltipBorder,
                color: chartTheme.tooltipText,
                borderRadius: '6px',
                fontSize: '11px',
                fontFamily: 'JetBrains Mono',
                boxShadow: '0 4px 12px rgba(0, 0, 0, 0.12)',
              }}
              itemStyle={{ color: chartTheme.tooltipText }}
              labelStyle={{ color: chartTheme.tickFill }}
            />
          </PieChart>
        </ResponsiveContainer>

        {/* Centered Metric Readout */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6">
          <span className="text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 leading-tight">
            {activeItem ? formatINR(activeItem.amount) : centerPrimary}
          </span>
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5 max-w-[104px] truncate">
            {activeItem ? `${activeItem.sharePercent.toFixed(1)}%` : centerSecondary}
          </span>
        </div>
      </div>

      {/* Synchronized Tabular Legend */}
      <ul className="sm:col-span-6 space-y-1.5 text-xs">
        {data.map((item, idx) => {
          const isHighlighted = hoveredIndex === idx;
          return (
            <li
              key={item.name}
              onMouseEnter={() => setHoveredIndex(idx)}
              onMouseLeave={() => setHoveredIndex(null)}
              className={`flex items-center justify-between gap-2 px-2 py-1 rounded transition-colors cursor-default ${
                isHighlighted
                  ? 'bg-slate-100 dark:bg-slate-800/80'
                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                  style={{ backgroundColor: item.color }}
                  aria-hidden="true"
                />
                <span className="text-slate-700 dark:text-slate-200 truncate">{item.name}</span>
              </span>
              <span className="flex items-center gap-2 font-mono text-[11px] tabular-nums shrink-0">
                <span className="text-slate-500 dark:text-slate-400">
                  {item.sharePercent.toFixed(1)}%
                </span>
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  {formatINR(item.amount)}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
});
