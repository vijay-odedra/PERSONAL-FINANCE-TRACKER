import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  FileSpreadsheet,
  Filter,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { transactionAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { useToast } from '../context/ToastContext';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, PAYMENT_METHODS } from '../utils/constants';
import { formatCurrency, formatDate } from '../utils/formatters';
import { downloadReportPDF, exportTransactionsToCSV } from '../utils/exportUtils';
import TransactionModal from '../components/TransactionModal';
import ConfirmModal from '../components/ConfirmModal';
import EmptyState from '../components/EmptyState';

export default function TransactionListPanel({
  mode = 'all', // 'all' | 'income' | 'expense'
  title,
  subtitle,
}) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { refreshNotifications, logNotification } = useNotifications();
  const currency = user?.currency || 'INR';
  const fileInputRef = useRef(null);

  const [transactions, setTransactions] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [summary, setSummary] = useState({ totalIncome: 0, totalExpenses: 0, netAmount: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState(mode === 'all' ? 'all' : mode);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sortBy, setSortBy] = useState('date');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);

  // Modals & action busy states
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [busyAction, setBusyAction] = useState(''); // 'pdf' | 'csv' | 'import'

  useEffect(() => {
    setTypeFilter(mode === 'all' ? 'all' : mode);
    setCategoryFilter('All');
    setPage(1);
  }, [mode]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const categoryOptions = useMemo(() => {
    if (typeFilter === 'income') return ['All', ...INCOME_CATEGORIES];
    if (typeFilter === 'expense') return ['All', ...EXPENSE_CATEGORIES];
    return ['All', ...Array.from(new Set([...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES]))];
  }, [typeFilter]);

  const fetchTransactions = useCallback(async () => {
    if (startDate && endDate && new Date(startDate) > new Date(endDate)) {
      setError('Start date cannot be later than end date.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const params = {
        page,
        limit: 10,
        sortBy,
        sortOrder,
        ...(typeFilter !== 'all' ? { type: typeFilter } : {}),
        ...(categoryFilter !== 'All' ? { category: categoryFilter } : {}),
        ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
        ...(startDate ? { startDate } : {}),
        ...(endDate ? { endDate } : {}),
      };
      const { data } = await transactionAPI.getAll(params);
      setTransactions(data.transactions || []);
      setPagination(data.pagination || { total: 0, page: 1, limit: 10, totalPages: 1 });
      setSummary(data.summary || { totalIncome: 0, totalExpenses: 0, netAmount: 0 });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load transactions.');
    } finally {
      setLoading(false);
    }
  }, [page, sortBy, sortOrder, typeFilter, categoryFilter, debouncedSearch, startDate, endDate]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  const handleSave = async (payload) => {
    try {
      if (editingTx?._id) {
        await transactionAPI.update(editingTx._id, payload);
        showToast('Transaction updated successfully.', 'success');
      } else {
        await transactionAPI.create(payload);
        showToast(
          `${payload.type === 'income' ? 'Income' : 'Expense'} added successfully.`,
          'success'
        );
      }
      setEditingTx(null);
      await Promise.all([fetchTransactions(), refreshNotifications()]);
    } catch (err) {
      await logNotification({
        title: 'Transaction Failed',
        message: err.response?.data?.message || 'Unable to save transaction.',
        category: 'transaction',
        severity: 'error',
        link: '/transactions',
      });
      throw err;
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await transactionAPI.remove(deleteTarget._id);
      showToast('Transaction deleted.', 'success');
      setDeleteTarget(null);
      await Promise.all([fetchTransactions(), refreshNotifications()]);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to delete transaction.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const fetchAllFilteredForExport = async () => {
    const params = {
      page: 1,
      limit: 1000,
      sortBy,
      sortOrder,
      ...(typeFilter !== 'all' ? { type: typeFilter } : {}),
      ...(categoryFilter !== 'All' ? { category: categoryFilter } : {}),
      ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {}),
    };
    const { data } = await transactionAPI.getAll(params);
    return {
      list: data.transactions || [],
      exportSummary: data.summary || summary,
    };
  };

  const handleExportPDF = async () => {
    if (busyAction || loading) return;
    setBusyAction('pdf');
    try {
      const { list, exportSummary } = await fetchAllFilteredForExport();
      const map = new Map();
      let total = 0;
      list.forEach((tx) => {
        total += tx.amount;
        const cur = map.get(tx.category) || { category: tx.category, amount: 0, count: 0 };
        cur.amount += tx.amount;
        cur.count += 1;
        map.set(tx.category, cur);
      });
      const breakdown = Array.from(map.values())
        .map((c) => ({
          ...c,
          amount: Number(c.amount.toFixed(2)),
          percentage: total > 0 ? Number(((c.amount / total) * 100).toFixed(1)) : 0,
        }))
        .sort((a, b) => b.amount - a.amount);

      const reportLabel =
        mode === 'income'
          ? 'Income Report'
          : mode === 'expense'
            ? 'Expense Report'
            : 'Transaction History Report';
      const periodStr =
        startDate || endDate
          ? `${startDate || 'Start'} to ${endDate || 'Present'}`
          : categoryFilter !== 'All'
            ? categoryFilter
            : 'All Records';

      const { filename } = downloadReportPDF({
        transactions: list,
        categoryBreakdown: breakdown,
        reportTitle: reportLabel,
        periodLabel: periodStr,
        userName: user?.name || 'User',
        userEmail: user?.email || '',
        currency,
        totals: {
          totalIncome: exportSummary.totalIncome,
          totalExpenses: exportSummary.totalExpenses,
          netBalance: exportSummary.netAmount,
        },
      });
      showToast(`Downloaded ${filename}`, 'success');
      await logNotification({
        title: 'PDF Report Generated Successfully',
        message: `${reportLabel} (${list.length} records) saved as ${filename}.`,
        category: 'report',
        severity: 'success',
        link: '/reports',
      });
    } catch (err) {
      showToast(err?.message || 'Failed to generate PDF report.', 'error');
      await logNotification({
        title: 'PDF Download Failed',
        message: err?.message || 'Failed to generate transaction PDF.',
        category: 'report',
        severity: 'error',
      });
    } finally {
      setBusyAction('');
    }
  };

  const handleExportCSV = async () => {
    if (busyAction || loading) return;
    setBusyAction('csv');
    try {
      const { list, exportSummary } = await fetchAllFilteredForExport();
      const reportLabel =
        mode === 'income'
          ? 'Income Report'
          : mode === 'expense'
            ? 'Expense Report'
            : 'Transaction History Report';
      const { filename } = exportTransactionsToCSV({
        transactions: list,
        reportTitle: reportLabel,
        periodLabel: startDate || endDate ? `${startDate || ''} to ${endDate || ''}` : 'Filtered',
        currency,
        totals: {
          totalIncome: exportSummary.totalIncome,
          totalExpenses: exportSummary.totalExpenses,
          netBalance: exportSummary.netAmount,
        },
      });
      showToast(`Exported ${filename}`, 'success');
      await logNotification({
        title: 'Report Export Completed',
        message: `Exported ${list.length} transactions to ${filename}.`,
        category: 'report',
        severity: 'success',
        link: '/transactions',
      });
    } catch (err) {
      showToast(err?.message || 'Failed to export CSV.', 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handleImportCSV = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || busyAction) return;

    setBusyAction('import');
    try {
      const text = await file.text();
      const rows = text
        .split(/\r?\n/)
        .map((r) => r.trim())
        .filter(Boolean);

      const headerIdx = rows.findIndex(
        (line) => line.toLowerCase().includes('title') && line.toLowerCase().includes('amount')
      );
      if (headerIdx === -1 || headerIdx >= rows.length - 1) {
        throw new Error('Invalid CSV format. Expected columns including Title, Type, Category, Amount.');
      }

      const parseCsvLine = (line) => {
        const out = [];
        let cur = '';
        let inQuotes = false;
        for (let i = 0; i < line.length; i += 1) {
          const ch = line[i];
          if (ch === '"' && line[i + 1] === '"') {
            cur += '"';
            i += 1;
          } else if (ch === '"') {
            inQuotes = !inQuotes;
          } else if (ch === ',' && !inQuotes) {
            out.push(cur.trim());
            cur = '';
          } else {
            cur += ch;
          }
        }
        out.push(cur.trim());
        return out;
      };

      const headers = parseCsvLine(rows[headerIdx]).map((h) => h.toLowerCase());
      const findCol = (needle) => headers.findIndex((h) => h.includes(needle));
      const idxDate = findCol('date');
      const idxTitle = findCol('title');
      const idxType = findCol('type');
      const idxCat = findCol('category');
      const idxMethod = findCol('method');
      const idxAmount = findCol('amount');
      const idxDesc = findCol('description');

      let imported = 0;
      for (let i = headerIdx + 1; i < rows.length; i += 1) {
        const cols = parseCsvLine(rows[i]);
        const txTitle = cols[idxTitle];
        const rawAmt = Number(String(cols[idxAmount] || '').replace(/[^0-9.-]/g, ''));
        if (!txTitle || !Number.isFinite(rawAmt) || rawAmt <= 0) continue;

        const rawType = String(cols[idxType] || 'expense').toLowerCase();
        const txType = rawType === 'income' ? 'income' : 'expense';
        const allowedCats = txType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
        const txCat = allowedCats.includes(cols[idxCat]) ? cols[idxCat] : 'Other';
        const txMethod = PAYMENT_METHODS.includes(cols[idxMethod]) ? cols[idxMethod] : 'UPI';
        const parsedDate = idxDate >= 0 && cols[idxDate] ? new Date(cols[idxDate]) : new Date();

        await transactionAPI.create({
          title: txTitle,
          type: txType,
          amount: rawAmt,
          category: txCat,
          paymentMethod: txMethod,
          date: Number.isNaN(parsedDate.getTime())
            ? new Date().toISOString().slice(0, 10)
            : parsedDate.toISOString().slice(0, 10),
          description: idxDesc >= 0 ? cols[idxDesc] || '' : '',
        });
        imported += 1;
      }

      if (imported === 0) {
        throw new Error('No valid transaction rows found in the selected CSV file.');
      }

      showToast(`Imported ${imported} transaction(s) from CSV.`, 'success');
      await Promise.all([
        fetchTransactions(),
        refreshNotifications(),
        logNotification({
          title: 'CSV Import Completed',
          message: `Successfully imported ${imported} transaction(s) from ${file.name}.`,
          category: 'system',
          severity: 'success',
          link: '/transactions',
        }),
      ]);
    } catch (err) {
      showToast(err?.message || 'Failed to import CSV file.', 'error');
    } finally {
      setBusyAction('');
    }
  };

  const resetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setTypeFilter(mode === 'all' ? 'all' : mode);
    setCategoryFilter('All');
    setStartDate('');
    setEndDate('');
    setSortBy('date');
    setSortOrder('desc');
    setPage(1);
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
            {title}
          </h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mode === 'all' && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleImportCSV}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={loading || Boolean(busyAction)}
                className="btn-secondary px-3 py-2 text-xs"
              >
                {busyAction === 'import' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                Import CSV
              </button>
            </>
          )}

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
            onClick={handleExportPDF}
            disabled={loading || Boolean(busyAction)}
            className="btn-secondary px-3 py-2 text-xs"
          >
            {busyAction === 'pdf' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5 text-[#1D6FEB]" />
            )}
            Download PDF
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingTx(null);
              setModalOpen(true);
            }}
            className="btn-primary px-3.5 py-2 text-xs"
          >
            <Plus className="h-4 w-4" />
            {mode === 'income'
              ? 'Add Income'
              : mode === 'expense'
                ? 'Add Expense'
                : 'Add Transaction'}
          </button>
        </div>
      </div>

      {/* Filtered Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {(mode === 'all' || mode === 'income') && (
          <div className="glass-card flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Filtered Income
              </p>
              <p className="mt-1 font-display text-xl font-bold text-emerald-600 dark:text-emerald-400">
                {formatCurrency(summary.totalIncome, currency)}
              </p>
            </div>
            <ArrowUpCircle className="h-8 w-8 text-emerald-500/80" />
          </div>
        )}

        {(mode === 'all' || mode === 'expense') && (
          <div className="glass-card flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Filtered Expenses
              </p>
              <p className="mt-1 font-display text-xl font-bold text-rose-600 dark:text-rose-400">
                {formatCurrency(summary.totalExpenses, currency)}
              </p>
            </div>
            <ArrowDownCircle className="h-8 w-8 text-rose-500/80" />
          </div>
        )}

        <div className="glass-card flex items-center justify-between p-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {mode === 'all' ? 'Net Amount' : 'Matching Records'}
            </p>
            <p className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white">
              {mode === 'all'
                ? formatCurrency(summary.netAmount, currency)
                : `${pagination.total} ${pagination.total === 1 ? 'record' : 'records'}`}
            </p>
          </div>
          <Filter className="h-7 w-7 text-brand-500/80" />
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="glass-card p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              className="input-field pl-10"
              placeholder="Search title, category, method, notes..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>

          {mode === 'all' && (
            <select
              className="input-field"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setCategoryFilter('All');
                setPage(1);
              }}
              aria-label="Filter by transaction type"
            >
              <option value="all">All Types</option>
              <option value="income">Income Only</option>
              <option value="expense">Expense Only</option>
            </select>
          )}

          <select
            className="input-field"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by category"
          >
            {categoryOptions.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'All' ? 'All Categories' : cat}
              </option>
            ))}
          </select>

          <div className="relative">
            <Calendar className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              type="date"
              className="input-field pl-9"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              title="Start date"
            />
          </div>

          <div className="relative">
            <Calendar className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              type="date"
              className="input-field pl-9"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              title="End date"
            />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Sort by:</span>
            <select
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
            >
              <option value="date">Date</option>
              <option value="amount">Amount</option>
              <option value="title">Title</option>
              <option value="category">Category</option>
            </select>
            <select
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
            >
              <option value="desc">Descending</option>
              <option value="asc">Ascending</option>
            </select>
          </div>

          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-brand-600 dark:text-slate-300 dark:hover:text-brand-400"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Filters
          </button>
        </div>
      </div>

      {/* Table / List */}
      <div className="glass-card overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
          </div>
        ) : error ? (
          <div className="p-8 text-center text-sm text-rose-600 dark:text-rose-400">{error}</div>
        ) : transactions.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Filter}
              title="No matching transactions found"
              description="Add a new entry or adjust your search and date filters."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setEditingTx(null);
                    setModalOpen(true);
                  }}
                  className="btn-primary"
                >
                  <Plus className="h-4 w-4" />
                  Add New Entry
                </button>
              }
            />
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3.5">Title &amp; Description</th>
                    <th className="px-4 py-3.5">Category</th>
                    <th className="px-4 py-3.5">Payment Method</th>
                    <th className="px-4 py-3.5">Date</th>
                    <th className="px-4 py-3.5 text-right">Amount</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {transactions.map((tx) => {
                    const isIncome = tx.type === 'income';
                    return (
                      <tr
                        key={tx._id}
                        className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-5 py-3.5">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {tx.title}
                          </div>
                          {(tx.description || tx.notes) && (
                            <div className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
                              {tx.description || tx.notes}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                isIncome ? 'bg-emerald-500' : 'bg-rose-500'
                              }`}
                            />
                            {tx.category}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                          {tx.paymentMethod}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                          {formatDate(tx.date)}
                        </td>
                        <td
                          className={`px-4 py-3.5 text-right font-display font-bold ${
                            isIncome
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {isIncome ? '+' : '-'}
                          {formatCurrency(tx.amount, currency)}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTx(tx);
                                setModalOpen(true);
                              }}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-brand-600 dark:text-slate-400 dark:hover:bg-slate-800"
                              title="Edit transaction"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(tx)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-500/10"
                              title="Delete transaction"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="divide-y divide-slate-100 dark:divide-slate-800 md:hidden">
              {transactions.map((tx) => {
                const isIncome = tx.type === 'income';
                return (
                  <div key={tx._id} className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">{tx.title}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {tx.category} • {tx.paymentMethod} • {formatDate(tx.date)}
                        </p>
                      </div>
                      <span
                        className={`font-display text-sm font-bold ${
                          isIncome
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {isIncome ? '+' : '-'}
                        {formatCurrency(tx.amount, currency)}
                      </span>
                    </div>
                    {tx.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">{tx.description}</p>
                    )}
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTx(tx);
                          setModalOpen(true);
                        }}
                        className="btn-secondary px-3 py-1.5 text-xs"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(tx)}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination */}
            <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 px-5 py-3.5 dark:border-slate-800 sm:flex-row">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Showing page <span className="font-semibold">{pagination.page}</span> of{' '}
                <span className="font-semibold">{pagination.totalPages}</span> ({pagination.total}{' '}
                total records)
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="btn-secondary px-3 py-1.5 text-xs"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                  className="btn-secondary px-3 py-1.5 text-xs"
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      <TransactionModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingTx(null);
        }}
        onSubmit={handleSave}
        initialData={editingTx}
        defaultType={mode === 'income' ? 'income' : 'expense'}
        lockType={mode !== 'all' && !editingTx}
      />

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Transaction"
        message={`Are you sure you want to delete "${deleteTarget?.title}"? Your balances and analytics will update immediately.`}
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
