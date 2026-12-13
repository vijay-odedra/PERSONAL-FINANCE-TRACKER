import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { CHART_COLORS } from '../utils/constants';
import { formatCurrency } from '../utils/formatters';

export default function ExpensePieChart({
  data = [],
  currency = 'INR',
  height = 215,
  showSideLegend = true,
}) {
  if (!data || data.length === 0) {
    return (
      <div
        className="flex items-center justify-center text-xs text-slate-400"
        style={{ height }}
      >
        No expense data available for this period.
      </div>
    );
  }

  const totalAmount = data.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

  return (
    <div
      className={`flex flex-col items-center gap-4 ${
        showSideLegend ? 'sm:flex-row sm:items-center sm:justify-between' : ''
      }`}
    >
      <div
        className="relative shrink-0"
        style={{ width: showSideLegend ? '164px' : '100%', height }}
      >
        <ResponsiveContainer>
          <PieChart>
            <Pie
              data={data}
              dataKey="amount"
              nameKey="category"
              cx="50%"
              cy="50%"
              innerRadius={50}
              outerRadius={74}
              paddingAngle={2}
              stroke="#ffffff"
              strokeWidth={1.5}
            >
              {data.map((entry, index) => (
                <Cell key={entry.category} fill={CHART_COLORS[index % CHART_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value, name) => [formatCurrency(value, currency), name]}
              contentStyle={{
                borderRadius: '10px',
                border: '1px solid #e2e8f0',
                backgroundColor: '#ffffff',
                color: '#0f172a',
                fontSize: '12px',
                boxShadow: '0 8px 24px -4px rgba(15, 23, 42, 0.12)',
              }}
            />
          </PieChart>
        </ResponsiveContainer>

        {/* Center Total Overlay (matching reference donut center) */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
          <span className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
            Total
          </span>
          <span className="mt-0.5 max-w-full truncate font-display text-sm font-extrabold text-slate-900 dark:text-white">
            {formatCurrency(totalAmount, currency)}
          </span>
        </div>
      </div>

      {showSideLegend && (
        <div className="w-full min-w-0 flex-1 space-y-2.5">
          {data.slice(0, 5).map((item, idx) => (
            <div key={item.category} className="space-y-0.5">
              <div className="flex items-center gap-2 text-xs">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                />
                <span className="truncate font-semibold text-slate-700 dark:text-slate-200">
                  {item.category}
                </span>
              </div>
              <div className="flex items-baseline gap-1.5 pl-4 text-[11px]">
                <span className="font-bold text-slate-900 tabular-nums dark:text-white">
                  {formatCurrency(item.amount, currency)}
                </span>
                <span className="text-slate-400">({item.percentage}%)</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
