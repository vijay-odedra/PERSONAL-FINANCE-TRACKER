import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Loader2,
  PiggyBank,
  Printer,
  Share2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { budgetAPI, dashboardAPI, transactionAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { useToast } from '../context/ToastContext';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, MONTHS } from '../utils/constants';
import { formatCurrency, formatDate, toDateInputValue } from '../utils/formatters';
import {
  downloadReportPDF,
  exportTransactionsToCSV,
  generateReportPDFData,
  printReportPDF,
  shareReportPDF,
} from '../utils/exportUtils';
import SummaryCard from '../components/SummaryCard';
import ReportPreviewModal from '../components/ReportPreviewModal';

const REPORT_TYPES = [
  { id: 'monthly', label: 'Monthly Expense Report' },
  { id: 'yearly', label: 'Yearly Expense Report' },
  { id: 'income', label: 'Income Report' },
  { id: 'expense', label: 'Expense Report' },
  { id: 'category', label: 'Category-wise Expense Report' },
  { id: 'budget', label: 'Budget Management Report' },
  { id: 'savings', label: 'Savings Report' },
  { id: 'transactions', label: 'Transaction History Report' },
  { id: 'summary', label: 'Financial Summary Report' },
  { id: 'custom', label: 'Custom Date Range Report' },
];

export default function ReportsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { logNotification } = useNotifications();
  const currency = user?.currency || 'INR';

  const now = new Date();
  const [reportType, setReportType] = useState('monthly');
  const [month, setMonth] = useState(now.getUTCMonth() + 1);
  const [year, setYear] = useState(now.getUTCFullYear());
  const [category, setCategory] = useState('All');

  const monthStartStr = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(
    2,
    '0'
  )}-01`;
  const [startDate, setStartDate] = useState(monthStartStr);
  const [endDate, setEndDate] = useState(toDateInputValue(now));

  const [transactions, setTransactions] = useState([]);
  const [budgets, setBudgets] = useState([]);
  const [budgetSummary, setBudgetSummary] = useState({});
  const [monthlySeries, setMonthlySeries] = useState([]);
  const [summary, setSummary] = useState({ totalIncome: 0, totalExpenses: 0, netAmount: 0 });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyAction, setBusyAction] = useState(''); // 'pdf' | 'csv' | 'preview' | 'print' | 'share'
  const [previewData, setPreviewData] = useState(null);

  const years = [year - 3, year - 2, year - 1, year, year + 1].filter((y) => y >= 2020);
  const allCategories = useMemo(
    () => ['All', ...Array.from(new Set([...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES]))],
    []
  );

  const fetchReportData = useCallback(async () => {
    if (reportType === 'custom') {
      if (!startDate || !endDate) {
        setError('Please select both start and end dates for a custom date range report.');
        setLoading(false);
        return;
      }
      if (new Date(startDate) > new Date(endDate)) {
        setError('Start date cannot be later than end date.');
        setLoading(false);
        return;
      }
    }

    setLoading(true);
    setError('');
    try {
      const txParams = {
        limit: 1000,
        sortBy: 'date',
        sortOrder: 'desc',
      };

      if (reportType === 'monthly') {
        txParams.type = 'expense';
        txParams.month = month;
        txParams.year = year;
      } else if (reportType === 'yearly') {
        txParams.type = 'expense';
        txParams.year = year;
      } else if (reportType === 'income') {
        txParams.type = 'income';
        txParams.month = month;
        txParams.year = year;
      } else if (reportType === 'expense') {
        txParams.type = 'expense';
        txParams.month = month;
        txParams.year = year;
      } else if (reportType === 'category') {
        txParams.type = 'expense';
        txParams.month = month;
        txParams.year = year;
        if (category !== 'All') {
          txParams.category = category;
        }
      } else if (reportType === 'budget') {
        txParams.type = 'expense';
        txParams.month = month;
        txParams.year = year;
      } else if (reportType === 'savings' || reportType === 'summary') {
        txParams.month = month;
        txParams.year = year;
      } else if (reportType === 'transactions') {
        txParams.year = year;
      } else if (reportType === 'custom') {
        txParams.startDate = startDate;
        txParams.endDate = endDate;
      }

      const [txRes, budgetRes, analyticsRes] = await Promise.all([
        transactionAPI.getAll(txParams),
        budgetAPI.getAll({ month, year }),
        dashboardAPI.getAnalytics({ year, month }),
      ]);

      setTransactions(txRes.data.transactions || []);
      setSummary(txRes.data.summary || { totalIncome: 0, totalExpenses: 0, netAmount: 0 });
      setBudgets(budgetRes.data.budgets || []);
      setBudgetSummary(budgetRes.data.summary || {});
      setMonthlySeries(analyticsRes.data.analytics?.monthlySeries || []);
    } catch (err) {
      setError(
        err.response?.data?.message || 'Unable to load report data. Please check your connection.'
      );
    } finally {
      setLoading(false);
    }
  }, [reportType, month, year, category, startDate, endDate]);

  useEffect(() => {
    fetchReportData();
  }, [fetchReportData]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map();
    let grandTotal = 0;
    transactions.forEach((tx) => {
      grandTotal += tx.amount;
      const existing = map.get(tx.category) || { category: tx.category, amount: 0, count: 0 };
      existing.amount += tx.amount;
      existing.count += 1;
      map.set(tx.category, existing);
    });
    return Array.from(map.values())
      .map((item) => ({
        ...item,
        amount: Number(item.amount.toFixed(2)),
        percentage: grandTotal > 0 ? Number(((item.amount / grandTotal) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [transactions]);

  const reportMeta = REPORT_TYPES.find((r) => r.id === reportType);
  const monthLabel = MONTHS.find((m) => m.value === month)?.label || '';
  const periodLabel = useMemo(() => {
    if (reportType === 'yearly' || reportType === 'transactions') return `${year}`;
    if (reportType === 'custom') return `${startDate} to ${endDate}`;
    return `${monthLabel} ${year}${
      reportType === 'category' && category !== 'All' ? ` (${category})` : ''
    }`;
  }, [reportType, year, monthLabel, category, startDate, endDate]);

  const buildPdfPayload = () => ({
    transactions,
    categoryBreakdown,
    budgets:
      reportType === 'budget' || reportType === 'summary' || reportType === 'monthly'
        ? budgets
        : [],
    monthlySeries:
      reportType === 'yearly' || reportType === 'savings' || reportType === 'summary'
        ? monthlySeries
        : [],
    reportTitle: reportMeta?.label || 'Financial Report',
    periodLabel,
    userName: user?.name || 'User',
    userEmail: user?.email || '',
    currency,
    totals: {
      totalIncome: summary.totalIncome,
      totalExpenses: summary.totalExpenses,
      netBalance: summary.netAmount,
      monthlyBudget: budgetSummary.monthlyBudget || 0,
      remainingBudget: budgetSummary.remainingBudget || 0,
    },
  });

  const handleDownloadPDF = async () => {
    if (busyAction || loading) return;
    setBusyAction('pdf');
    try {
      const { filename } = downloadReportPDF(buildPdfPayload());
      showToast(`Downloaded ${filename}`, 'success');
      await logNotification({
        title: 'PDF Report Generated Successfully',
        message: `${reportMeta?.label || 'Report'} (${periodLabel}) saved as ${filename}.`,
        category: 'report',
        severity: 'success',
        link: '/reports',
      });
    } catch (err) {
      const errMsg = err?.message || 'Could not generate PDF report.';
      showToast(`PDF download failed: ${errMsg}`, 'error');
      await logNotification({
        title: 'PDF Download Failed',
        message: `Failed to generate ${reportMeta?.label || 'report'}: ${errMsg}`,
        category: 'report',
        severity: 'error',
        link: '/reports',
      });
    } finally {
      setBusyAction('');
    }
  };

  const handlePreviewPDF = () => {
    if (busyAction || loading) return;
    setBusyAction('preview');
    try {
      const payload = buildPdfPayload();
      const generated = generateReportPDFData(payload);
      setPreviewData({
        ...generated,
        reportTitle: payload.reportTitle,
        periodLabel: payload.periodLabel,
        totals: payload.totals,
      });
    } catch (err) {
      showToast(err?.message || 'Unable to generate report preview.', 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handlePrintPDF = () => {
    if (busyAction || loading) return;
    setBusyAction('print');
    try {
      printReportPDF(buildPdfPayload());
      showToast('Print view opened.', 'info');
    } catch (err) {
      showToast(err?.message || 'Failed to open print document.', 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handleSharePDF = async () => {
    if (busyAction || loading) return;
    setBusyAction('share');
    try {
      const result = await shareReportPDF(buildPdfPayload());
      if (result.method === 'web_share') {
        showToast('Report PDF shared successfully.', 'success');
      } else if (result.method === 'download_and_copy') {
        showToast('PDF downloaded & summary copied to clipboard for sharing.', 'success');
      } else if (result.method === 'download_only') {
        showToast('PDF downloaded for sharing.', 'success');
      }
      if (result.method !== 'cancelled') {
        await logNotification({
          title: 'Report Shared',
          message: `Shared ${reportMeta?.label || 'Financial Report'} (${periodLabel}).`,
          category: 'report',
          severity: 'info',
          link: '/reports',
        });
      }
    } catch (err) {
      showToast(err?.message || 'Unable to share report.', 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handleExportCSV = async () => {
    if (busyAction || loading) return;
    setBusyAction('csv');
    try {
      const { filename } = exportTransactionsToCSV({
        transactions,
        reportTitle: reportMeta?.label || 'Financial Report',
        periodLabel,
        currency,
        totals: {
          totalIncome: summary.totalIncome,
          totalExpenses: summary.totalExpenses,
          netBalance: summary.netAmount,
        },
      });
      showToast(`CSV exported as ${filename}`, 'success');
      await logNotification({
        title: 'Report Export Completed',
        message: `Exported ${transactions.length} records to ${filename}.`,
        category: 'report',
        severity: 'success',
        link: '/reports',
      });
    } catch (err) {
      showToast(err?.message || 'Failed to export CSV report.', 'error');
    } finally {
      setBusyAction('');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Action Controls */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="font-display text-[22px] font-bold tracking-tight text-slate-900 dark:text-white">
            Reports &amp; PDF Statements
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Generate A4 PDF financial statements with charts, preview, print, share, and CSV export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePreviewPDF}
            disabled={loading || Boolean(busyAction)}
            className="btn-secondary px-3 py-2 text-xs"
          >
            {busyAction === 'preview' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Eye className="h-3.5 w-3.5 text-[#1D6FEB]" />
            )}
            Preview Report
          </button>

          <button
            type="button"
            onClick={handlePrintPDF}
            disabled={loading || Boolean(busyAction)}
            className="btn-secondary px-3 py-2 text-xs"
          >
            {busyAction === 'print' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Printer className="h-3.5 w-3.5" />
            )}
            Print Report
          </button>

          <button
            type="button"
            onClick={handleSharePDF}
            disabled={loading || Boolean(busyAction)}
            className="btn-secondary px-3 py-2 text-xs"
          >
            {busyAction === 'share' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Share2 className="h-3.5 w-3.5" />
            )}
            Share Report
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            disabled={loading || Boolean(busyAction)}
            className="btn-secondary px-3 py-2 text-xs"
          >
            {busyAction === 'csv' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            )}
            Export CSV
          </button>

          <button
            type="button"
            onClick={handleDownloadPDF}
            disabled={loading || Boolean(busyAction)}
            className="btn-primary px-3.5 py-2 text-xs"
          >
            {busyAction === 'pdf' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            {busyAction === 'pdf' ? 'Generating PDF...' : 'Download PDF'}
          </button>
        </div>
      </div>

      {/* Quick Report Presets + Configuration */}
      <div className="glass-card space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Quick Presets:
          </span>
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'monthly', label: 'Monthly Report' },
              { id: 'yearly', label: 'Yearly Report' },
              { id: 'budget', label: 'Budget Report' },
              { id: 'savings', label: 'Savings Report' },
              { id: 'summary', label: 'Executive Summary' },
              { id: 'custom', label: 'Custom Date Range' },
            ].map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setReportType(preset.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  reportType === preset.id
                    ? 'bg-[#EAF2FF] text-[#1D6FEB] dark:bg-brand-600/25 dark:text-brand-300'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Report Type
            </label>
            <select
              className="input-field"
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
            >
              {REPORT_TYPES.map((rt) => (
                <option key={rt.id} value={rt.id}>
                  {rt.label}
                </option>
              ))}
            </select>
          </div>

          {reportType === 'custom' ? (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Start Date
                </label>
                <div className="relative">
                  <Calendar className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="date"
                    className="input-field pl-9"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  End Date
                </label>
                <div className="relative">
                  <Calendar className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="date"
                    className="input-field pl-9"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              {reportType !== 'yearly' && reportType !== 'transactions' && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Month
                  </label>
                  <select
                    className="input-field"
                    value={month}
                    onChange={(e) => setMonth(Number(e.target.value))}
                  >
                    {MONTHS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Year
                </label>
                <select
                  className="input-field"
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                >
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          {reportType === 'category' && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Category Filter
              </label>
              <select
                className="input-field"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {allCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'All' ? 'All Categories' : cat}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Report Totals */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <SummaryCard
          title="Report Income"
          value={summary.totalIncome}
          subtitle={periodLabel}
          icon={TrendingUp}
          accent="emerald"
          currency={currency}
        />
        <SummaryCard
          title="Report Expenses"
          value={summary.totalExpenses}
          subtitle={periodLabel}
          icon={TrendingDown}
          accent="rose"
          currency={currency}
        />
        <SummaryCard
          title={reportType === 'budget' ? 'Remaining Budget' : 'Net Savings / Balance'}
          value={reportType === 'budget' ? budgetSummary.remainingBudget || 0 : summary.netAmount}
          subtitle={
            reportType === 'budget'
              ? `${budgets.length} budget caps configured`
              : `${transactions.length} transactions included`
          }
          icon={PiggyBank}
          accent="blue"
          currency={currency}
        />
      </div>

      {/* Category Summary, Budget Breakdown & Transaction Table */}
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-[#1D6FEB]" />
        </div>
      ) : error ? (
        <div className="glass-card p-8 text-center">
          <p className="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>
          <button type="button" onClick={fetchReportData} className="btn-primary mt-4 text-xs">
            Retry
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {(reportType === 'budget' || reportType === 'summary') && budgets.length > 0 && (
            <div className="glass-card overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Budget Management Summary ({monthLabel} {year})
                </h3>
                <span className="text-xs text-slate-500">
                  {budgets.length} active budget{budgets.length === 1 ? '' : 's'}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                    <tr>
                      <th className="px-5 py-2.5">Scope / Category</th>
                      <th className="px-4 py-2.5 text-right">Limit</th>
                      <th className="px-4 py-2.5 text-right">Spent</th>
                      <th className="px-4 py-2.5 text-right">Remaining</th>
                      <th className="px-5 py-2.5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {budgets.map((b) => (
                      <tr key={b._id}>
                        <td className="px-5 py-3 font-semibold text-slate-800 dark:text-white">
                          {b.category}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {formatCurrency(b.amount, currency)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums">
                          {formatCurrency(b.spent, currency)}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-semibold tabular-nums ${
                            b.remaining < 0 ? 'text-rose-600' : 'text-emerald-600'
                          }`}
                        >
                          {formatCurrency(b.remaining, currency)}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                              b.isExceeded
                                ? 'bg-[#FEE2E2] text-[#B91C1C]'
                                : (b.percentageUsed || 0) >= 80
                                  ? 'bg-[#FEF3C7] text-[#B45309]'
                                  : 'bg-[#DCFCE7] text-[#15803D]'
                            }`}
                          >
                            {b.isExceeded ? 'Exceeded' : `${Math.round(b.percentageUsed || 0)}% used`}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <div className="glass-card p-5">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Category Summary
              </h3>
              <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">{periodLabel}</p>

              {categoryBreakdown.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">No data for this report.</p>
              ) : (
                <div className="space-y-2.5">
                  {categoryBreakdown.map((item) => (
                    <div
                      key={item.category}
                      className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 dark:border-slate-800"
                    >
                      <div>
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                          {item.category}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {item.count} entries • {item.percentage}%
                        </p>
                      </div>
                      <span className="font-display text-xs font-bold text-slate-900 tabular-nums dark:text-white">
                        {formatCurrency(item.amount, currency)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="glass-card overflow-hidden lg:col-span-2">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-[#1D6FEB]" />
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    {reportMeta?.label} ({periodLabel})
                  </h3>
                </div>
                <span className="text-xs font-medium text-slate-500">
                  {transactions.length} records
                </span>
              </div>

              {transactions.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-400">
                  No transactions match this report criteria.
                </p>
              ) : (
                <div className="max-h-[460px] overflow-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      <tr>
                        <th className="px-5 py-3">Date</th>
                        <th className="px-4 py-3">Title</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3">Type</th>
                        <th className="px-5 py-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {transactions.map((tx) => (
                        <tr key={tx._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="whitespace-nowrap px-5 py-3 text-slate-500 dark:text-slate-400">
                            {formatDate(tx.date)}
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                            {tx.title}
                          </td>
                          <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                            {tx.category}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-semibold capitalize ${
                                tx.type === 'income'
                                  ? 'bg-[#DCFCE7] text-[#15803D] dark:bg-emerald-500/20 dark:text-emerald-300'
                                  : 'bg-[#FEE2E2] text-[#B91C1C] dark:bg-rose-500/20 dark:text-rose-300'
                              }`}
                            >
                              {tx.type}
                            </span>
                          </td>
                          <td
                            className={`whitespace-nowrap px-5 py-3 text-right font-semibold tabular-nums ${
                              tx.type === 'income'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {tx.type === 'income' ? '+' : '-'}
                            {formatCurrency(tx.amount, currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <ReportPreviewModal
        isOpen={Boolean(previewData)}
        previewData={previewData}
        currency={currency}
        onClose={() => setPreviewData(null)}
        onDownload={handleDownloadPDF}
        onPrint={handlePrintPDF}
        onShare={handleSharePDF}
      />
    </div>
  );
}
