import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  Loader2,
  Plus,
  Target,
  Trash2,
  TrendingDown,
  Wallet,
  X,
} from 'lucide-react';
import { budgetAPI, transactionAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { useToast } from '../context/ToastContext';
import { BUDGET_CATEGORIES, MONTHS } from '../utils/constants';
import { formatCurrency } from '../utils/formatters';
import { downloadReportPDF } from '../utils/exportUtils';
import SummaryCard from '../components/SummaryCard';
import ConfirmModal from '../components/ConfirmModal';
import EmptyState from '../components/EmptyState';

export default function BudgetsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { refreshNotifications, logNotification } = useNotifications();
  const currency = user?.currency || 'INR';
  const [exportingPdf, setExportingPdf] = useState(false);

  const now = new Date();
  const [month, setMonth] = useState(now.getUTCMonth() + 1);
  const [year, setYear] = useState(now.getUTCFullYear());

  const [budgets, setBudgets] = useState([]);
  const [summary, setSummary] = useState({
    monthlyBudget: 0,
    totalExpenses: 0,
    remainingBudget: 0,
    percentageUsed: 0,
    isExceeded: false,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState(null);
  const [form, setForm] = useState({ category: 'Overall', amount: '', notes: '' });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Delete state
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const years = [year - 2, year - 1, year, year + 1].filter((y) => y >= 2020);

  const fetchBudgets = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await budgetAPI.getAll({ month, year });
      setBudgets(data.budgets || []);
      setSummary(
        data.summary || {
          monthlyBudget: 0,
          totalExpenses: 0,
          remainingBudget: 0,
          percentageUsed: 0,
          isExceeded: false,
        }
      );
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load budgets.');
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  useEffect(() => {
    fetchBudgets();
  }, [fetchBudgets]);

  const openModal = (budget = null) => {
    setFormError('');
    if (budget) {
      setEditingBudget(budget);
      setForm({
        category: budget.category,
        amount: budget.amount,
        notes: budget.notes || '',
      });
    } else {
      setEditingBudget(null);
      setForm({ category: 'Overall', amount: '', notes: '' });
    }
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    const parsedAmount = Number(form.amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 1) {
      setFormError('Budget amount must be at least 1.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        category: form.category,
        amount: parsedAmount,
        month,
        year,
        notes: form.notes.trim(),
      };
      if (editingBudget?._id) {
        await budgetAPI.update(editingBudget._id, payload);
        showToast('Budget updated successfully.', 'success');
      } else {
        await budgetAPI.create(payload);
        showToast('Budget created successfully.', 'success');
      }
      setModalOpen(false);
      await Promise.all([fetchBudgets(), refreshNotifications()]);
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to save budget.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await budgetAPI.remove(deleteTarget._id);
      showToast('Budget removed.', 'success');
      setDeleteTarget(null);
      await Promise.all([fetchBudgets(), refreshNotifications()]);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to delete budget.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const selectedMonthLabel = MONTHS.find((m) => m.value === month)?.label || '';

  const handleDownloadBudgetPDF = async () => {
    if (exportingPdf || loading) return;
    setExportingPdf(true);
    try {
      const txRes = await transactionAPI.getAll({
        type: 'expense',
        month,
        year,
        limit: 1000,
      });
      const txList = txRes.data.transactions || [];
      const catBreakdown = (summary.categorySpending || []).map((c) => ({
        category: c.category,
        amount: c.spent,
        count: c.count,
        percentage:
          summary.totalExpenses > 0
            ? Number(((c.spent / summary.totalExpenses) * 100).toFixed(1))
            : 0,
      }));

      const { filename } = downloadReportPDF({
        transactions: txList,
        categoryBreakdown: catBreakdown,
        budgets,
        reportTitle: 'Budget Management Report',
        periodLabel: `${selectedMonthLabel} ${year}`,
        userName: user?.name || 'User',
        userEmail: user?.email || '',
        currency,
        totals: {
          totalIncome: 0,
          totalExpenses: summary.totalExpenses || 0,
          netBalance: summary.remainingBudget || 0,
          monthlyBudget: summary.monthlyBudget || 0,
          remainingBudget: summary.remainingBudget || 0,
        },
      });
      showToast(`Downloaded ${filename}`, 'success');
      await logNotification({
        title: 'PDF Report Generated Successfully',
        message: `Budget Management Report (${selectedMonthLabel} ${year}) saved as ${filename}.`,
        category: 'report',
        severity: 'success',
        link: '/budgets',
      });
    } catch (err) {
      showToast(err?.message || 'Failed to generate Budget PDF.', 'error');
      await logNotification({
        title: 'PDF Download Failed',
        message: err?.message || 'Could not generate Budget Management PDF.',
        category: 'report',
        severity: 'error',
      });
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Period Filter */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
            Budget Management
          </h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Set overall monthly limits and category caps to control overspending.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            className="input-field w-auto"
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            aria-label="Select month"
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
            aria-label="Select year"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleDownloadBudgetPDF}
            disabled={loading || exportingPdf}
            className="btn-secondary px-3 py-2 text-xs"
          >
            {exportingPdf ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5 text-[#1D6FEB]" />
            )}
            Download PDF
          </button>
          <button type="button" onClick={() => openModal()} className="btn-primary">
            <Plus className="h-4 w-4" />
            Set Budget
          </button>
        </div>
      </div>

      {/* Exceeded Warning */}
      {summary.isExceeded && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3.5 text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
          <div className="text-sm">
            <p className="font-semibold">Budget Exceeded Warning ({selectedMonthLabel} {year})</p>
            <p className="text-xs opacity-90">
              Total expenses ({formatCurrency(summary.totalExpenses, currency)}) have exceeded your
              monthly budget ({formatCurrency(summary.monthlyBudget, currency)}) by{' '}
              {formatCurrency(Math.abs(summary.remainingBudget), currency)}.
            </p>
          </div>
        </div>
      )}

      {/* Monthly Budget Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <SummaryCard
          title="Monthly Budget"
          value={summary.monthlyBudget}
          subtitle={`${selectedMonthLabel} ${year}`}
          icon={Target}
          accent="purple"
          currency={currency}
          badgeText={summary.hasOverallBudget ? 'Overall Cap' : 'Category Sum'}
        />
        <SummaryCard
          title="Total Expenses"
          value={summary.totalExpenses}
          subtitle={`${summary.percentageUsed}% of monthly budget`}
          icon={TrendingDown}
          accent="rose"
          currency={currency}
        />
        <SummaryCard
          title="Remaining Budget"
          value={summary.remainingBudget}
          subtitle={summary.remainingBudget >= 0 ? 'Available to spend' : 'Over budget'}
          icon={Wallet}
          accent={summary.remainingBudget >= 0 ? 'emerald' : 'rose'}
          currency={currency}
          badgeText={summary.remainingBudget >= 0 ? 'On Track' : 'Exceeded'}
        />
      </div>

      {/* Budgets List */}
      <div className="glass-card p-6">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Monthly Budget Breakdown — {selectedMonthLabel} {year}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Track progress bars and remaining allowance per category
            </p>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
          </div>
        ) : error ? (
          <p className="py-8 text-center text-sm text-rose-600">{error}</p>
        ) : budgets.length === 0 ? (
          <EmptyState
            icon={Target}
            title={`No budgets configured for ${selectedMonthLabel} ${year}`}
            description="Create an Overall monthly budget or category-specific limits like Food, Rent, and Travel."
            action={
              <button type="button" onClick={() => openModal()} className="btn-primary">
                <Plus className="h-4 w-4" />
                Create First Budget
              </button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {budgets.map((budget) => {
              const widthPct = Math.min(100, budget.percentageUsed || 0);
              return (
                <div
                  key={budget._id}
                  className={`rounded-2xl border p-5 transition-all ${
                    budget.isExceeded
                      ? 'border-rose-200 bg-rose-50/40 dark:border-rose-500/30 dark:bg-rose-500/5'
                      : 'border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-display text-base font-bold text-slate-900 dark:text-white">
                          {budget.category}
                        </span>
                        {budget.isExceeded ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                            <AlertTriangle className="h-3 w-3" />
                            Exceeded
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            Healthy
                          </span>
                        )}
                      </div>
                      {budget.notes && (
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {budget.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openModal(budget)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-brand-600 dark:text-slate-400 dark:hover:bg-slate-800"
                        title="Edit budget"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(budget)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-100 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-500/15"
                        title="Delete budget"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="text-slate-600 dark:text-slate-300">
                        Spent{' '}
                        <strong className="text-slate-900 dark:text-white">
                          {formatCurrency(budget.spent, currency)}
                        </strong>{' '}
                        of {formatCurrency(budget.amount, currency)}
                      </span>
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {budget.percentageUsed}%
                      </span>
                    </div>

                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          budget.isExceeded
                            ? 'bg-rose-500'
                            : widthPct >= 80
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                        }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>

                    <p
                      className={`text-xs font-medium ${
                        budget.remaining < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {budget.remaining >= 0
                        ? `Remaining Budget: ${formatCurrency(budget.remaining, currency)}`
                        : `Exceeded by: ${formatCurrency(Math.abs(budget.remaining), currency)}`}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add/Edit Budget Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="glass-card w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {editingBudget ? 'Edit Budget' : `Set Budget (${selectedMonthLabel} ${year})`}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-5 space-y-4">
              {formError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                  {formError}
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Budget Scope / Category
                </label>
                <select
                  className="input-field"
                  value={form.category}
                  disabled={Boolean(editingBudget)}
                  onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                >
                  {BUDGET_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat === 'Overall' ? 'Overall Monthly Budget' : cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Budget Limit ({currency}) *
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  className="input-field"
                  placeholder="20000"
                  value={form.amount}
                  onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
                  required
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Notes
                </label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="Optional budget reminder..."
                  value={form.notes}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                />
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" disabled={submitting} className="btn-primary">
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {editingBudget ? 'Update Budget' : 'Save Budget'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Budget"
        message={`Remove the "${deleteTarget?.category}" budget for ${selectedMonthLabel} ${year}?`}
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
