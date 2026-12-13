import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCurrency } from '../utils/formatters';

function formatCompactAxis(val) {
  const abs = Math.abs(val);
  if (abs >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${Math.round(val / 1_000)}K`;
  return val;
}

export default function MonthlyIncomeExpenseBarChart({
  data = [],
  currency = 'INR',
  height = 240,
  variant = 'bars', // 'bars' | 'combo'
}) {
  if (!data || data.length === 0) {
    return (
      <div
        className="flex items-center justify-center text-sm text-slate-400"
        style={{ height }}
      >
        No monthly data available yet.
      </div>
    );
  }

  const tooltipStyle = {
    borderRadius: '10px',
    border: '1px solid #e2e8f0',
    backgroundColor: '#ffffff',
    color: '#0f172a',
    fontSize: '12px',
    boxShadow: '0 8px 24px -4px rgba(15, 23, 42, 0.12)',
  };

  if (variant === 'combo') {
    return (
      <div style={{ width: '100%', height }}>
        <ResponsiveContainer>
          <ComposedChart data={data} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: '#64748b' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{ fontSize: 11, fill: '#64748b' }}
              axisLine={false}
              tickLine={false}
              tickFormatter={formatCompactAxis}
            />
            <Tooltip
              cursor={{ fill: 'rgba(29, 111, 235, 0.05)' }}
              formatter={(value, name) => [formatCurrency(value, currency), name]}
              contentStyle={tooltipStyle}
            />
            <Bar
              dataKey="income"
              name="Income"
              fill="#1D6FEB"
              radius={[4, 4, 0, 0]}
              maxBarSize={22}
            />
            <Line
              type="monotone"
              dataKey="expense"
              name="Expenses"
              stroke="#10B981"
              strokeWidth={2.4}
              dot={{ r: 3.5, fill: '#10B981', stroke: '#ffffff', strokeWidth: 1.5 }}
              activeDot={{ r: 5 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    );
  }

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 6, left: -12, bottom: 0 }} barGap={6}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: '#64748b' }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={{ fontSize: 11, fill: '#64748b' }}
            axisLine={false}
            tickLine={false}
            tickFormatter={formatCompactAxis}
          />
          <Tooltip
            cursor={{ fill: 'rgba(29, 111, 235, 0.05)' }}
            formatter={(value, name) => [formatCurrency(value, currency), name]}
            contentStyle={tooltipStyle}
          />
          <Bar
            dataKey="income"
            name="Income"
            fill="#1D6FEB"
            radius={[4, 4, 0, 0]}
            maxBarSize={18}
          />
          <Bar
            dataKey="expense"
            name="Expenses"
            fill="#F59E0B"
            radius={[4, 4, 0, 0]}
            maxBarSize={18}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
