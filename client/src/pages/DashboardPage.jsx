import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Coins,
  CreditCard,
  Download,
  FileDown,
  Landmark,
  Loader2,
  MoreVertical,
  PiggyBank,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Target,
  Wallet,
} from 'lucide-react';
import { budgetAPI, dashboardAPI, transactionAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { useToast } from '../context/ToastContext';
import { CHART_COLORS, MONTHS } from '../utils/constants';
import { formatCurrency, formatDate } from '../utils/formatters';
import { downloadReportPDF } from '../utils/exportUtils';
import SummaryCard from '../components/SummaryCard';
import TransactionModal from '../components/TransactionModal';
import CashflowFunnelCard from '../components/CashflowFunnelCard';
import ExpensePieChart from '../charts/ExpensePieChart';
import MonthlyIncomeExpenseBarChart from '../charts/MonthlyIncomeExpenseBarChart';

const PERIOD_OPTIONS = [
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'this_year', label: 'This Year' },
  { value: 'all_time', label: 'All Time' },
];

const TREND_RANGE_OPTIONS = [
  { value: '6m', label: 'Last 6 Months' },
  { value: '12m', label: 'This Year' },
  { value: '30d', label: 'Last 30 Days' },
];

function extractSparkline(series = [], valueFn, fallbackVal = 0) {
  const slice = (series || []).slice(-10).map(valueFn);
  const hasVariance = slice.some((v) => v !== 0);
  if (slice.length >= 2 && hasVariance) return slice;
  // Subtle baseline when user has no historical points yet
  return [
    fallbackVal * 0.65 || 2,
    fallbackVal * 0.72 || 4,
    fallbackVal * 0.68 || 3,
    fallbackVal * 0.85 || 5,
    fallbackVal * 0.78 || 4,
    fallbackVal * 0.92 || 6,
    fallbackVal || 5,
    fallbackVal * 1.04 || 7,
  ];
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { refreshNotifications, logNotification } = useNotifications();
  const navigate = useNavigate();
  const currency = user?.currency || 'INR';

  const [period, setPeriod] = useState('this_month');
  const [trendRange, setTrendRange] = useState('6m');
  const [rightTableTab, setRightTableTab] = useState('categories'); // 'categories' | 'budgets'
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);

  const [summary, setSummary] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [budgetReport, setBudgetReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [modalDefaultType, setModalDefaultType] = useState('expense');

  const fetchDashboardData = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError('');
      try {
        const now = new Date();
        let targetYear = now.getUTCFullYear();
        let targetMonth = now.getUTCMonth() + 1;

        if (period === 'last_month') {
          const prev = new Date(Date.UTC(targetYear, targetMonth - 2, 1));
          targetYear = prev.getUTCFullYear();
          targetMonth = prev.getUTCMonth() + 1;
        }

        const [summaryRes, analyticsRes, budgetsRes] = await Promise.all([
          dashboardAPI.getSummary({ period }),
          dashboardAPI.getAnalytics({ year: targetYear, month: targetMonth }),
          budgetAPI.getAll({ month: targetMonth, year: targetYear }),
        ]);

        setSummary(summaryRes.data.summary);
        setAnalytics(analyticsRes.data.analytics);
        setBudgetReport(budgetsRes.data);
      } catch (err) {
        setError(err.response?.data?.message || 'Unable to load dashboard data.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [period]
  );

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  const handleQuickAdd = async (payload) => {
    try {
      await transactionAPI.create(payload);
      showToast(
        `${payload.type === 'income' ? 'Income' : 'Expense'} added successfully.`,
        'success'
      );
      await Promise.all([fetchDashboardData({ silent: true }), refreshNotifications()]);
    } catch (err) {
      await logNotification({
        title: 'Transaction Failed',
        message: err.response?.data?.message || 'Unable to save transaction.',
        category: 'transaction',
        severity: 'error',
      });
      throw err;
    }
  };

  const handleManualRefresh = async () => {
    if (refreshing) return;
    await Promise.all([fetchDashboardData({ silent: true }), refreshNotifications()]);
    showToast('Dashboard data synchronized.', 'success');
    await logNotification({
      title: 'Data Synchronization Completed',
      message: 'Dashboard metrics, budgets, and transactions are up to date.',
      category: 'system',
      severity: 'info',
      link: '/dashboard',
    });
  };

  const handleQuickPdfDownload = async (scope) => {
    if (downloadingPdf) return;
    setActionsMenuOpen(false);
    setDownloadingPdf(true);
    try {
      const now = new Date();
      const targetYear = now.getUTCFullYear();
      const targetMonth = now.getUTCMonth() + 1;
      const monthName = MONTHS.find((m) => m.value === targetMonth)?.label || '';

      const txParams =
        scope === 'yearly'
          ? { year: targetYear, limit: 1000 }
          : { month: targetMonth, year: targetYear, limit: 1000 };

      const [txRes, bRes] = await Promise.all([
        transactionAPI.getAll(txParams),
        budgetAPI.getAll({ month: targetMonth, year: targetYear }),
      ]);

      const txList = txRes.data.transactions || [];
      const txSum = txRes.data.summary || {};
      const catBreakdown =
        scope === 'yearly'
          ? analytics?.categoryBreakdownYear || []
          : analytics?.categoryBreakdownMonth || [];

      const reportTitle =
        scope === 'yearly' ? 'Yearly Financial Report' : 'Monthly Financial Report';
      const periodStr = scope === 'yearly' ? `${targetYear}` : `${monthName} ${targetYear}`;

      const { filename } = downloadReportPDF({
        transactions: txList,
        categoryBreakdown: catBreakdown,
        budgets: bRes.data.budgets || [],
        monthlySeries: analytics?.monthlySeries || [],
        reportTitle,
        periodLabel: periodStr,
        userName: user?.name || 'User',
        userEmail: user?.email || '',
        currency,
        totals: {
          totalIncome: txSum.totalIncome || 0,
          totalExpenses: txSum.totalExpenses || 0,
          netBalance: txSum.netAmount || 0,
          monthlyBudget: bRes.data.summary?.monthlyBudget || 0,
          remainingBudget: bRes.data.summary?.remainingBudget || 0,
        },
      });
      showToast(`Downloaded ${filename}`, 'success');
      await logNotification({
        title: 'PDF Report Generated Successfully',
        message: `${reportTitle} (${periodStr}) saved as ${filename}.`,
        category: 'report',
        severity: 'success',
        link: '/reports',
      });
    } catch (err) {
      showToast(err?.message || 'PDF download failed.', 'error');
      await logNotification({
        title: 'PDF Download Failed',
        message: err?.message || 'Failed to generate dashboard PDF report.',
        category: 'report',
        severity: 'error',
      });
    } finally {
      setDownloadingPdf(false);
    }
  };

  const openQuickModal = (type) => {
    setActionsMenuOpen(false);
    setModalDefaultType(type);
    setModalOpen(true);
  };

  const trendChartData = useMemo(() => {
    if (!analytics) return [];
    if (trendRange === '12m') return analytics.monthlySeries || [];
    if (trendRange === '30d') {
      return (analytics.dailySeries || []).slice(-10).map((d) => ({
        ...d,
        savings: Number(((d.income || 0) - (d.expense || 0)).toFixed(2)),
      }));
    }
    return analytics.lastSixMonthsSeries || [];
  }, [analytics, trendRange]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#1D6FEB]" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="glass-card p-8 text-center">
        <p className="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>
        <button type="button" onClick={() => fetchDashboardData()} className="btn-primary mt-4">
          Retry
        </button>
      </div>
    );
  }

  const comparisons = summary?.comparisons || {};
  const budgetSummary = budgetReport?.summary || {};
  const budgetsList = budgetReport?.budgets || [];
  const monthlyBudget = budgetSummary.monthlyBudget || 0;
  const monthExpenses = budgetSummary.totalExpenses || 0;
  const remainingBudget = budgetSummary.remainingBudget || 0;
  const rawBudgetPercent = Math.round(budgetSummary.percentageUsed || 0);

  const pieData =
    period === 'this_year' || period === 'all_time'
      ? analytics?.categoryBreakdownYear || []
      : analytics?.categoryBreakdownMonth || [];

  const periodLabel = PERIOD_OPTIONS.find((p) => p.value === period)?.label || 'This Month';
  const comparisonSubtitle = period === 'this_month' ? 'vs last month' : periodLabel;

  const monthlySeries = analytics?.monthlySeries || [];
  const dailySeries = analytics?.dailySeries || [];
  const sparkSource =
    dailySeries.some((d) => d.income > 0 || d.expense > 0) ? dailySeries : monthlySeries;

  const incomeSpark = extractSparkline(
    sparkSource,
    (d) => d.income || 0,
    summary?.totalIncome || 0
  );
  const expenseSpark = extractSparkline(
    sparkSource,
    (d) => d.expense || 0,
    summary?.totalExpenses || 0
  );
  const balanceSpark = extractSparkline(
    sparkSource,
    (d) => (d.income || 0) - (d.expense || 0),
    summary?.availableBalance || 0
  );
  const savingsSpark = extractSparkline(
    monthlySeries,
    (d) => d.savings || 0,
    summary?.totalSavings || 0
  );

  return (
    <div className="space-y-4">
      {/* Top Dashboard Title & Toolbar (matching reference header bar) */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-[22px] font-bold tracking-tight text-slate-900 dark:text-white">
            Personal Finance Dashboard
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Real-time overview of your financial performance, cashflow, and budgets
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Date / Period Picker */}
          <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
            <Calendar className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              aria-label="Dashboard period filter"
              className="bg-transparent pr-1 text-xs font-medium text-slate-700 focus:outline-none dark:text-slate-200"
            >
              {PERIOD_OPTIONS.map((opt) => (
                <option
                  key={opt.value}
                  value={opt.value}
                  className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white"
                >
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Refresh Button */}
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={refreshing}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          {/* Filters -> Transactions */}
          <button
            type="button"
            onClick={() => navigate('/transactions')}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filters
          </button>

          {/* Quick Add Primary CTA */}
          <button
            type="button"
            onClick={() => openQuickModal('expense')}
            className="btn-primary px-3 py-1.5 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Entry
          </button>

          {/* More Actions Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setActionsMenuOpen((p) => !p)}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              aria-label="Quick actions menu"
            >
              <MoreVertical className="h-4 w-4" />
            </button>

            {actionsMenuOpen && (
              <div className="absolute right-0 top-full z-20 mt-1.5 w-44 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => openQuickModal('income')}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Plus className="h-3.5 w-3.5 text-emerald-600" />
                  Add Income
                </button>
                <button
                  type="button"
                  onClick={() => openQuickModal('expense')}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Plus className="h-3.5 w-3.5 text-rose-600" />
                  Add Expense
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActionsMenuOpen(false);
                    navigate('/budgets');
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Target className="h-3.5 w-3.5 text-[#7C3AED]" />
                  Set Monthly Budget
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickPdfDownload('monthly')}
                  disabled={downloadingPdf}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Download className="h-3.5 w-3.5 text-[#1D6FEB]" />
                  Monthly PDF Report
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickPdfDownload('yearly')}
                  disabled={downloadingPdf}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Download className="h-3.5 w-3.5 text-emerald-600" />
                  Yearly PDF Report
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActionsMenuOpen(false);
                    navigate('/reports');
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <FileDown className="h-3.5 w-3.5 text-[#1D6FEB]" />
                  All Reports &amp; Preview
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Budget Exceeded Alert Banner */}
      {budgetSummary.isExceeded && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>
              <strong>Budget Alert:</strong> Monthly expenses ({formatCurrency(monthExpenses, currency)}) exceeded your limit of{' '}
              {formatCurrency(monthlyBudget, currency)}.
            </span>
          </div>
          <Link to="/budgets" className="font-semibold text-rose-700 underline dark:text-rose-300">
            Review Budgets
          </Link>
        </div>
      )}

      {/* Row 1: 6 KPI Cards with Colored Circular Icons + Sparklines */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <SummaryCard
          title="Total Income"
          value={summary?.totalIncome || 0}
          subtitle={comparisonSubtitle}
          deltaPct={period === 'this_month' ? comparisons.incomeChangePct : null}
          badgeText={period !== 'this_month' ? `${summary?.incomeCount || 0} entries` : null}
          icon={Wallet}
          accent="blue"
          currency={currency}
          sparklineData={incomeSpark}
        />

        <SummaryCard
          title="Available Balance"
          value={summary?.availableBalance || 0}
          subtitle={comparisonSubtitle}
          deltaPct={period === 'this_month' ? comparisons.balanceChangePct : null}
          badgeText={
            period !== 'this_month'
              ? (summary?.availableBalance || 0) >= 0
                ? 'Positive'
                : 'Deficit'
              : null
          }
          icon={Landmark}
          accent="emerald"
          currency={currency}
          sparklineData={balanceSpark}
        />

        <SummaryCard
          title="Total Expenses"
          value={summary?.totalExpenses || 0}
          subtitle={comparisonSubtitle}
          deltaPct={period === 'this_month' ? comparisons.expenseChangePct : null}
          invertDelta
          badgeText={period !== 'this_month' ? `${summary?.expenseCount || 0} entries` : null}
          icon={CreditCard}
          accent="amber"
          currency={currency}
          sparklineData={expenseSpark}
        />

        <SummaryCard
          title="Monthly Budget"
          value={monthlyBudget}
          displayValue={monthlyBudget > 0 ? formatCurrency(monthlyBudget, currency) : 'Not Set'}
          subtitle={monthlyBudget > 0 ? `${budgetsList.length} active caps` : 'Configure limit'}
          badgeText={monthlyBudget > 0 ? `${rawBudgetPercent}% used` : 'Setup'}
          icon={Target}
          accent="purple"
          currency={currency}
          sparklineData={expenseSpark}
        />

        <SummaryCard
          title="Remaining Budget"
          value={remainingBudget}
          subtitle={monthlyBudget > 0 ? 'Left this month' : 'No budget cap'}
          badgeText={
            monthlyBudget > 0 ? (budgetSummary.isExceeded ? 'Exceeded' : 'On Track') : 'Optional'
          }
          icon={PiggyBank}
          accent="teal"
          currency={currency}
          sparklineData={balanceSpark}
        />

        <SummaryCard
          title="Total Savings"
          value={summary?.totalSavings || 0}
          subtitle={comparisonSubtitle}
          deltaPct={period === 'this_month' ? comparisons.savingsChangePct : null}
          badgeText={
            period !== 'this_month' && summary?.totalIncome > 0
              ? `${Math.round(((summary?.totalSavings || 0) / summary.totalIncome) * 100)}% saved`
              : null
          }
          icon={Coins}
          accent="rose"
          currency={currency}
          sparklineData={savingsSpark}
        />
      </div>

      {/* Row 2: 3-Column Bento Grid (Cashflow Trend | Expense Insights | Cashflow Pipeline) */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left: Combo Bar + Line Chart */}
        <div className="glass-card p-5 xl:col-span-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-[15px] font-bold text-slate-900 dark:text-white">
              Cashflow Trend
            </h2>

            <select
              value={trendRange}
              onChange={(e) => setTrendRange(e.target.value)}
              aria-label="Cashflow trend range"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              {TREND_RANGE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="mb-3 flex items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#1D6FEB]" />
              Income ({currency})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#10B981]" />
              Expenses ({currency})
            </span>
          </div>

          <MonthlyIncomeExpenseBarChart
            data={trendChartData}
            currency={currency}
            height={225}
            variant="combo"
          />
        </div>

        {/* Middle: Donut Chart + Legend */}
        <div className="glass-card flex flex-col justify-between p-5 xl:col-span-4">
          <div>
            <h2 className="mb-3 font-display text-[15px] font-bold text-slate-900 dark:text-white">
              Expense Insights
            </h2>
            <ExpensePieChart data={pieData} currency={currency} height={210} showSideLegend />
          </div>

          <div className="mt-3 flex justify-end border-t border-slate-100 pt-2.5 dark:border-slate-800">
            <Link
              to="/reports"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D6FEB] hover:underline dark:text-brand-400"
            >
              View full report
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* Right: Cashflow & Budget Pipeline Funnel */}
        <div className="xl:col-span-3">
          <CashflowFunnelCard
            summary={summary || {}}
            budgetSummary={budgetSummary}
            budgets={budgetsList}
            currency={currency}
            periodLabel={periodLabel}
          />
        </div>
      </div>

      {/* Row 3: 2-Column Tables (Recent Transactions | Top Spending Categories & Budgets) */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Recent Transactions Table */}
        <div className="glass-card flex flex-col justify-between p-5 xl:col-span-7">
          <div>
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <h2 className="font-display text-[15px] font-bold text-slate-900 dark:text-white">
                Recent Transactions
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openQuickModal('income')}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-400"
                >
                  + Income
                </button>
                <button
                  type="button"
                  onClick={() => openQuickModal('expense')}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 dark:border-slate-700 dark:bg-slate-800 dark:text-rose-400"
                >
                  + Expense
                </button>
              </div>
            </div>

            {summary?.recentTransactions?.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <tr>
                      <th className="py-2.5 pr-3">Title</th>
                      <th className="py-2.5 pr-3">Category</th>
                      <th className="py-2.5 pr-3">Date</th>
                      <th className="py-2.5 pr-3">Method</th>
                      <th className="py-2.5 pr-3">Status</th>
                      <th className="py-2.5 text-right">Amount ({currency})</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {summary.recentTransactions.slice(0, 5).map((tx) => {
                      const isIncome = tx.type === 'income';
                      return (
                        <tr
                          key={tx._id}
                          className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                        >
                          <td className="py-3 pr-3 font-semibold text-[#1D6FEB] dark:text-brand-400">
                            {tx.title}
                          </td>
                          <td className="py-3 pr-3 text-slate-700 dark:text-slate-300">
                            {tx.category}
                          </td>
                          <td className="whitespace-nowrap py-3 pr-3 text-slate-500 dark:text-slate-400">
                            {formatDate(tx.date)}
                          </td>
                          <td className="whitespace-nowrap py-3 pr-3 text-slate-500 dark:text-slate-400">
                            {tx.paymentMethod}
                          </td>
                          <td className="py-3 pr-3">
                            <span
                              className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                                isIncome
                                  ? 'bg-[#DCFCE7] text-[#15803D] dark:bg-emerald-500/20 dark:text-emerald-300'
                                  : 'bg-[#FEE2E2] text-[#B91C1C] dark:bg-rose-500/20 dark:text-rose-300'
                              }`}
                            >
                              {isIncome ? 'Income' : 'Expense'}
                            </span>
                          </td>
                          <td className="whitespace-nowrap py-3 text-right font-semibold text-slate-900 tabular-nums dark:text-white">
                            {isIncome ? '+' : '-'}
                            {formatCurrency(tx.amount, currency)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-10 text-center text-xs text-slate-400">
                No transactions yet. Click <strong>+ Income</strong> or <strong>+ Expense</strong> above to add your first entry.
              </div>
            )}
          </div>

          <div className="mt-3 flex justify-end border-t border-slate-100 pt-2.5 dark:border-slate-800">
            <Link
              to="/transactions"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D6FEB] hover:underline dark:text-brand-400"
            >
              View all transactions
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* Top Categories by Spend / Active Budgets Table */}
        <div className="glass-card flex flex-col justify-between p-5 xl:col-span-5">
          <div>
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <h2 className="font-display text-[15px] font-bold text-slate-900 dark:text-white">
                {rightTableTab === 'categories' ? 'Top Categories by Spend' : 'Monthly Budgets'}
              </h2>

              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setRightTableTab('categories')}
                  className={`rounded-md px-2.5 py-0.5 font-medium transition-colors ${
                    rightTableTab === 'categories'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  Categories
                </button>
                <button
                  type="button"
                  onClick={() => setRightTableTab('budgets')}
                  className={`rounded-md px-2.5 py-0.5 font-medium transition-colors ${
                    rightTableTab === 'budgets'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  Budgets
                </button>
              </div>
            </div>

            {rightTableTab === 'categories' ? (
              pieData.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <tr>
                        <th className="py-2.5 pr-3">Category</th>
                        <th className="py-2.5 pr-3 text-right">Spent ({currency})</th>
                        <th className="py-2.5 pr-3 text-right">% of Total</th>
                        <th className="py-2.5 text-right">Entries</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {pieData.slice(0, 5).map((item, idx) => (
                        <tr
                          key={item.category}
                          className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                        >
                          <td className="py-3 pr-3 font-semibold text-slate-800 dark:text-slate-100">
                            <span className="inline-flex items-center gap-2">
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{
                                  backgroundColor: CHART_COLORS[idx % CHART_COLORS.length],
                                }}
                              />
                              {item.category}
                            </span>
                          </td>
                          <td className="whitespace-nowrap py-3 pr-3 text-right font-semibold text-slate-900 tabular-nums dark:text-white">
                            {formatCurrency(item.amount, currency)}
                          </td>
                          <td className="py-3 pr-3 text-right text-slate-600 tabular-nums dark:text-slate-300">
                            {item.percentage}%
                          </td>
                          <td className="py-3 text-right font-medium text-slate-600 tabular-nums dark:text-slate-300">
                            {item.count}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="py-10 text-center text-xs text-slate-400">
                  No category expenses recorded for {periodLabel.toLowerCase()}.
                </div>
              )
            ) : budgetsList.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <tr>
                      <th className="py-2.5 pr-3">Category</th>
                      <th className="py-2.5 pr-3 text-right">Spent</th>
                      <th className="py-2.5 pr-3 text-right">Limit</th>
                      <th className="py-2.5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {budgetsList.slice(0, 5).map((b) => (
                      <tr
                        key={b._id}
                        className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <td className="py-3 pr-3 font-semibold text-slate-800 dark:text-slate-100">
                          {b.category}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-3 text-right font-semibold text-slate-900 tabular-nums dark:text-white">
                          {formatCurrency(b.spent, currency)}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-3 text-right text-slate-600 tabular-nums dark:text-slate-300">
                          {formatCurrency(b.amount, currency)}
                        </td>
                        <td className="py-3 text-right">
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                              b.isExceeded
                                ? 'bg-[#FEE2E2] text-[#B91C1C] dark:bg-rose-500/20 dark:text-rose-300'
                                : (b.percentageUsed || 0) >= 80
                                  ? 'bg-[#FEF3C7] text-[#B45309] dark:bg-amber-500/20 dark:text-amber-300'
                                  : 'bg-[#DCFCE7] text-[#15803D] dark:bg-emerald-500/20 dark:text-emerald-300'
                            }`}
                          >
                            {b.isExceeded ? 'Over' : `${Math.round(b.percentageUsed || 0)}%`}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-10 text-center text-xs text-slate-400">
                No budgets set for this month yet.
              </div>
            )}
          </div>

          <div className="mt-3 flex justify-end border-t border-slate-100 pt-2.5 dark:border-slate-800">
            <Link
              to={rightTableTab === 'categories' ? '/analytics' : '/budgets'}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D6FEB] hover:underline dark:text-brand-400"
            >
              {rightTableTab === 'categories' ? 'View all analytics' : 'View all budgets'}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>

      <TransactionModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSubmit={handleQuickAdd}
        defaultType={modalDefaultType}
      />
    </div>
  );
}
