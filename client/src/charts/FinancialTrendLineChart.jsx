import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCurrency } from '../utils/formatters';

export default function FinancialTrendLineChart({
  data = [],
  currency = 'INR',
  height = 270,
  showSavings = true,
}) {
  if (!data || data.length === 0) {
    return (
      <div
        className="flex items-center justify-center text-sm text-slate-400"
        style={{ height }}
      >
        No trend data available yet.
      </div>
    );
  }

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 10, right: 12, left: -8, bottom: 0 }}>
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
            tickFormatter={(val) => (val >= 1000 ? `${Math.round(val / 1000)}K` : val)}
          />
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
          <Legend wrapperStyle={{ fontSize: '12px' }} />
          <Line
            type="monotone"
            dataKey="income"
            name="Income"
            stroke="#1D6FEB"
            strokeWidth={2.5}
            dot={{ r: 3, fill: '#1D6FEB', stroke: '#ffffff', strokeWidth: 1.5 }}
            activeDot={{ r: 5 }}
          />
          <Line
            type="monotone"
            dataKey="expense"
            name="Expenses"
            stroke="#EF4444"
            strokeWidth={2.3}
            dot={{ r: 3, fill: '#EF4444', stroke: '#ffffff', strokeWidth: 1.5 }}
            activeDot={{ r: 5 }}
          />
          {showSavings && (
            <Line
              type="monotone"
              dataKey="savings"
              name="Net Savings"
              stroke="#10B981"
              strokeWidth={2.5}
              dot={{ r: 3, fill: '#10B981', stroke: '#ffffff', strokeWidth: 1.5 }}
              activeDot={{ r: 5 }}
            />
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
