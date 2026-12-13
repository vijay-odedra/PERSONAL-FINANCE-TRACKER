import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatCurrency } from '../utils/formatters';

const STAGE_COLORS = [
  'bg-[#E6F0FF] text-slate-800 dark:bg-blue-500/20 dark:text-blue-100',
  'bg-[#E5F6EE] text-slate-800 dark:bg-emerald-500/20 dark:text-emerald-100',
  'bg-[#FEF3DF] text-slate-800 dark:bg-amber-500/20 dark:text-amber-100',
  'bg-[#F1ECFF] text-slate-800 dark:bg-violet-500/20 dark:text-violet-100',
];

const WIDTH_TIERS = ['w-full', 'w-[91%]', 'w-[82%]', 'w-[73%]'];

export default function CashflowFunnelCard({
  summary = {},
  budgetSummary = {},
  budgets = [],
  currency = 'INR',
  periodLabel = 'This Month',
}) {
  const [viewMode, setViewMode] = useState('cashflow'); // 'cashflow' | 'budgets'

  const totalIncome = summary.totalIncome || 0;
  const totalExpenses = summary.totalExpenses || 0;
  const netSavings = summary.totalSavings || 0;
  const monthlyBudget = budgetSummary.monthlyBudget || 0;

  const savingsRate =
    totalIncome > 0 ? Number(((netSavings / totalIncome) * 100).toFixed(1)) : 0;

  const cashflowStages = [
    {
      label: 'Total Income',
      value: formatCurrency(totalIncome, currency),
      meta: `(${summary.incomeCount || 0})`,
    },
    {
      label: 'Monthly Budget',
      value: monthlyBudget > 0 ? formatCurrency(monthlyBudget, currency) : 'Not Set',
      meta: budgets.length > 0 ? `(${budgets.length})` : '',
    },
    {
      label: 'Total Expenses',
      value: formatCurrency(totalExpenses, currency),
      meta: `(${summary.expenseCount || 0})`,
    },
    {
      label: 'Net Savings',
      value: formatCurrency(netSavings, currency),
      meta: `(${savingsRate}%)`,
    },
  ];

  const budgetStages =
    budgets.length > 0
      ? budgets.slice(0, 4).map((b) => ({
          label: b.category,
          value: formatCurrency(b.spent, currency),
          meta: `/ ${formatCurrency(b.amount, currency)}`,
        }))
      : null;

  const activeStages = viewMode === 'budgets' && budgetStages ? budgetStages : cashflowStages;

  return (
    <div className="glass-card flex flex-col justify-between p-5">
      <div>
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="font-display text-[15px] font-bold text-slate-900 dark:text-white">
            Cashflow Pipeline
          </h2>

          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('cashflow')}
              className={`rounded-md px-2 py-0.5 font-medium transition-colors ${
                viewMode === 'cashflow'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
              }`}
            >
              {periodLabel}
            </button>
            {budgets.length > 0 && (
              <button
                type="button"
                onClick={() => setViewMode('budgets')}
                className={`rounded-md px-2 py-0.5 font-medium transition-colors ${
                  viewMode === 'budgets'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
              >
                Budgets
              </button>
            )}
          </div>
        </div>

        {/* Stacked Narrowing Funnel Tiers (matching reference Sales Pipeline) */}
        <div className="flex flex-col items-center space-y-2 py-1">
          {activeStages.map((stage, idx) => (
            <div
              key={stage.label}
              className={`${WIDTH_TIERS[idx % WIDTH_TIERS.length]} ${
                STAGE_COLORS[idx % STAGE_COLORS.length]
              } flex items-center justify-between rounded-lg px-3.5 py-2.5 text-xs transition-all`}
            >
              <span className="truncate font-semibold">{stage.label}</span>
              <div className="ml-2 flex shrink-0 items-baseline gap-1 tabular-nums">
                <span className="font-bold text-slate-900 dark:text-white">{stage.value}</span>
                {stage.meta && (
                  <span className="text-[11px] text-slate-500 dark:text-slate-300">
                    {stage.meta}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom Metric (matching "Conversion Rate 19.6%" in reference) */}
      <div className="mt-4 flex flex-col items-center border-t border-slate-100 pt-3 text-center dark:border-slate-800">
        {viewMode === 'budgets' && monthlyBudget > 0 ? (
          <>
            <span className="text-[11px] font-medium text-slate-400">Budget Utilization</span>
            <span className="mt-0.5 font-display text-lg font-extrabold text-[#1D6FEB] dark:text-brand-400">
              {Math.round(budgetSummary.percentageUsed || 0)}%
            </span>
          </>
        ) : (
          <>
            <span className="text-[11px] font-medium text-slate-400">Savings Rate</span>
            <span
              className={`mt-0.5 font-display text-lg font-extrabold ${
                savingsRate >= 0
                  ? 'text-[#1D6FEB] dark:text-brand-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {savingsRate}%
            </span>
          </>
        )}
        <Link
          to="/budgets"
          className="mt-1 text-[11px] font-semibold text-[#1D6FEB] hover:underline dark:text-brand-400"
        >
          Manage budgets &rarr;
        </Link>
      </div>
    </div>
  );
}
