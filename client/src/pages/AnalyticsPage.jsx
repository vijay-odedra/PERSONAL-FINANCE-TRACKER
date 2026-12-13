import { useCallback, useEffect, useState } from 'react';
import { Calendar, Clock, Download, Loader2, TrendingDown } from 'lucide-react';
import { budgetAPI, dashboardAPI, transactionAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { useToast } from '../context/ToastContext';
import { CHART_COLORS, MONTHS } from '../utils/constants';
import { formatCurrency } from '../utils/formatters';
import { downloadReportPDF } from '../utils/exportUtils';
import SummaryCard from '../components/SummaryCard';
import ExpensePieChart from '../charts/ExpensePieChart';
import MonthlyIncomeExpenseBarChart from '../charts/MonthlyIncomeExpenseBarChart';
import FinancialTrendLineChart from '../charts/FinancialTrendLineChart';

export default function AnalyticsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { logNotification } = useNotifications();
  const currency = user?.currency || 'INR';
  const [exportingPdf, setExportingPdf] = useState(false);

  const now = new Date();
  const [year, setYear] = useState(now.getUTCFullYear());
  const [month, setMonth] = useState(now.getUTCMonth() + 1);
  const [trendMode, setTrendMode] = useState('monthly'); // 'monthly' | 'daily'

  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const years = [year - 2, year - 1, year, year + 1].filter((y) => y >= 2020);

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await dashboardAPI.getAnalytics({ year, month });
      setAnalytics(data.analytics);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load analytics.');
    } finally {
      setLoading(false);
    }
  }, [year, month]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-9 w-9 animate-spin text-brand-600" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="glass-card p-8 text-center">
        <p className="text-sm text-rose-600">{error}</p>
        <button type="button" onClick={fetchAnalytics} className="btn-primary mt-4">
          Retry
        </button>
      </div>
    );
  }

  const periods = analytics?.expensePeriods || {};
  const categoryList = analytics?.categoryBreakdownYear || [];
  const selectedMonthName = MONTHS.find((m) => m.value === month)?.label || '';

  const handleDownloadAnalyticsPDF = async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    try {
      const [txRes, budgetRes] = await Promise.all([
        transactionAPI.getAll({ year, limit: 1000 }),
        budgetAPI.getAll({ month, year }),
      ]);
      const txSummary = txRes.data.summary || {};
      const { filename } = downloadReportPDF({
        transactions: txRes.data.transactions || [],
        categoryBreakdown: categoryList,
        budgets: budgetRes.data.budgets || [],
        monthlySeries: analytics?.monthlySeries || [],
        reportTitle: 'Yearly Financial Analytics Report',
        periodLabel: `${year}`,
        userName: user?.name || 'User',
        userEmail: user?.email || '',
        currency,
        totals: {
          totalIncome: txSummary.totalIncome || 0,
          totalExpenses: txSummary.totalExpenses || 0,
          netBalance: txSummary.netAmount || 0,
          monthlyBudget: budgetRes.data.summary?.monthlyBudget || 0,
          remainingBudget: budgetRes.data.summary?.remainingBudget || 0,
        },
      });
      showToast(`Downloaded ${filename}`, 'success');
      await logNotification({
        title: 'PDF Report Generated Successfully',
        message: `Yearly Financial Analytics Report (${year}) saved as ${filename}.`,
        category: 'report',
        severity: 'success',
        link: '/analytics',
      });
    } catch (err) {
      showToast(err?.message || 'Failed to generate Analytics PDF.', 'error');
      await logNotification({
        title: 'PDF Download Failed',
        message: err?.message || 'Could not generate Analytics PDF.',
        category: 'report',
        severity: 'error',
      });
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
            Financial Analytics
          </h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Daily, weekly, monthly, yearly, and category-wise spending insights.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <select
            className="input-field w-auto"
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
          >
            {MONTHS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
          <select
            className="input-field w-auto"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleDownloadAnalyticsPDF}
            disabled={exportingPdf}
            className="btn-primary px-3.5 py-2 text-xs"
          >
            {exportingPdf ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            Download PDF
          </button>
        </div>
      </div>

      {/* Period Expense Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          title="Daily Expenses"
          value={periods.daily || 0}
          subtitle="Spent today"
          icon={Clock}
          accent="blue"
          currency={currency}
        />
        <SummaryCard
          title="Weekly Expenses"
          value={periods.weekly || 0}
          subtitle="Last 7 days"
          icon={Calendar}
          accent="amber"
          currency={currency}
        />
        <SummaryCard
          title="Monthly Expenses"
          value={periods.monthly || 0}
          subtitle={`${selectedMonthName} ${year}`}
          icon={TrendingDown}
          accent="rose"
          currency={currency}
        />
        <SummaryCard
          title="Yearly Expenses"
          value={periods.yearly || 0}
          subtitle={`Full year ${year}`}
          icon={TrendingDown}
          accent="emerald"
          currency={currency}
        />
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="glass-card p-6 lg:col-span-2">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Monthly Income vs Expenses ({year})
          </h3>
          <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
            Side-by-side comparison across all 12 months
          </p>
          <MonthlyIncomeExpenseBarChart
            data={analytics?.monthlySeries || []}
            currency={currency}
            height={310}
          />
        </div>

        <div className="glass-card p-6">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Category Distribution ({selectedMonthName})
          </h3>
          <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
            Selected month expense share
          </p>
          <ExpensePieChart
            data={analytics?.categoryBreakdownMonth || []}
            currency={currency}
            height={240}
          />
        </div>
      </div>

      {/* Trend Line Chart */}
      <div className="glass-card p-6">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Financial Trends
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {trendMode === 'monthly'
                ? `Monthly income, expenses & net savings in ${year}`
                : 'Daily income & expenses over the last 30 days'}
            </p>
          </div>
          <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {[
              { id: 'monthly', label: '12-Month Trend' },
              { id: 'daily', label: '30-Day Daily Trend' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTrendMode(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                  trendMode === tab.id
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <FinancialTrendLineChart
          data={trendMode === 'monthly' ? analytics?.monthlySeries : analytics?.dailySeries}
          currency={currency}
          height={310}
          showSavings={trendMode === 'monthly'}
        />
      </div>

      {/* Category-wise Spending Breakdown */}
      <div className="glass-card p-6">
        <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
          Category-wise Spending ({year})
        </h3>
        <p className="mb-5 text-xs text-slate-500 dark:text-slate-400">
          Ranked breakdown of where your money went this year
        </p>

        {categoryList.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">
            No expenses recorded for {year}.
          </p>
        ) : (
          <div className="space-y-4">
            {categoryList.map((item, idx) => (
              <div key={item.category} className="space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                    />
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      {item.category}
                    </span>
                    <span className="text-xs text-slate-400">
                      ({item.count} {item.count === 1 ? 'tx' : 'txs'})
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="font-display font-bold text-slate-900 dark:text-white">
                      {formatCurrency(item.amount, currency)}
                    </span>
                    <span className="ml-2 text-xs text-slate-500">{item.percentage}%</span>
                  </div>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${item.percentage}%`,
                      backgroundColor: CHART_COLORS[idx % CHART_COLORS.length],
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
