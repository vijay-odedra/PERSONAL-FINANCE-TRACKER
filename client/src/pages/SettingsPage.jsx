import { useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  Loader2,
  Moon,
  RefreshCw,
  Save,
  Sun,
  User,
} from 'lucide-react';
import { budgetAPI, dashboardAPI, transactionAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { CURRENCIES } from '../utils/constants';
import { downloadReportPDF, exportTransactionsToCSV } from '../utils/exportUtils';

export default function SettingsPage() {
  const { user, updateProfile, refreshProfile } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const { refreshNotifications, logNotification } = useNotifications();

  const [name, setName] = useState(user?.name || '');
  const [currency, setCurrency] = useState(user?.currency || 'INR');
  const [saving, setSaving] = useState(false);
  const [backupBusy, setBackupBusy] = useState(''); // 'sync' | 'pdf' | 'csv'

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      showToast('Name must be at least 2 characters.', 'error');
      return;
    }

    setSaving(true);
    try {
      await updateProfile({ name: name.trim(), currency });
      showToast('Profile settings updated successfully.', 'success');
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
          Profile &amp; Settings
        </h2>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
          Manage your account preferences, display currency, and appearance.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="glass-card space-y-5 p-6">
        <div className="flex items-center gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400">
            <User className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Account Details
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">{user?.email}</p>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Full Name
          </label>
          <input
            type="text"
            className="input-field"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Display Currency
          </label>
          <select
            className="input-field"
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
          >
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex justify-end">
          <button type="submit" disabled={saving} className="btn-primary">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Changes
          </button>
        </div>
      </form>

      <div className="glass-card flex items-center justify-between p-6">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Theme Preference
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Currently using {isDark ? 'Dark Mode' : 'Light Mode'}
          </p>
        </div>
        <button type="button" onClick={toggleTheme} className="btn-secondary">
          {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          Switch to {isDark ? 'Light' : 'Dark'} Mode
        </button>
      </div>

      <div className="glass-card space-y-4 p-6">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Data Backup &amp; Synchronization
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Sync your cloud records across devices or export a complete financial backup.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={Boolean(backupBusy)}
            onClick={async () => {
              setBackupBusy('sync');
              try {
                await Promise.all([refreshProfile(), refreshNotifications()]);
                showToast('Data synchronization completed.', 'success');
                await logNotification({
                  title: 'Data Synchronization Completed',
                  message: 'Account profile, preferences, and notifications synchronized.',
                  category: 'system',
                  severity: 'success',
                });
              } catch {
                showToast('Synchronization failed. Please check your connection.', 'error');
              } finally {
                setBackupBusy('');
              }
            }}
            className="btn-secondary text-xs"
          >
            {backupBusy === 'sync' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4 text-[#1D6FEB]" />
            )}
            Sync Data Now
          </button>

          <button
            type="button"
            disabled={Boolean(backupBusy)}
            onClick={async () => {
              setBackupBusy('csv');
              try {
                const { data } = await transactionAPI.getAll({ limit: 1000 });
                const list = data.transactions || [];
                const sum = data.summary || {};
                const { filename } = exportTransactionsToCSV({
                  transactions: list,
                  reportTitle: 'Full Data Backup',
                  periodLabel: 'All Time',
                  currency: user?.currency || currency,
                  totals: {
                    totalIncome: sum.totalIncome || 0,
                    totalExpenses: sum.totalExpenses || 0,
                    netBalance: sum.netAmount || 0,
                  },
                });
                showToast(`Backup saved as ${filename}`, 'success');
                await logNotification({
                  title: 'Data Backup Completed',
                  message: `Full CSV backup (${list.length} records) saved as ${filename}.`,
                  category: 'system',
                  severity: 'success',
                });
              } catch {
                showToast('Failed to export backup CSV.', 'error');
              } finally {
                setBackupBusy('');
              }
            }}
            className="btn-secondary text-xs"
          >
            {backupBusy === 'csv' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            )}
            Backup CSV
          </button>

          <button
            type="button"
            disabled={Boolean(backupBusy)}
            onClick={async () => {
              setBackupBusy('pdf');
              try {
                const now = new Date();
                const [txRes, bRes, aRes] = await Promise.all([
                  transactionAPI.getAll({ limit: 1000 }),
                  budgetAPI.getAll({ month: now.getUTCMonth() + 1, year: now.getUTCFullYear() }),
                  dashboardAPI.getAnalytics({
                    month: now.getUTCMonth() + 1,
                    year: now.getUTCFullYear(),
                  }),
                ]);
                const sum = txRes.data.summary || {};
                const { filename } = downloadReportPDF({
                  transactions: txRes.data.transactions || [],
                  categoryBreakdown: aRes.data.analytics?.categoryBreakdownYear || [],
                  budgets: bRes.data.budgets || [],
                  monthlySeries: aRes.data.analytics?.monthlySeries || [],
                  reportTitle: 'Financial Summary Backup',
                  periodLabel: 'All Time',
                  userName: user?.name || 'User',
                  userEmail: user?.email || '',
                  currency: user?.currency || currency,
                  totals: {
                    totalIncome: sum.totalIncome || 0,
                    totalExpenses: sum.totalExpenses || 0,
                    netBalance: sum.netAmount || 0,
                    monthlyBudget: bRes.data.summary?.monthlyBudget || 0,
                    remainingBudget: bRes.data.summary?.remainingBudget || 0,
                  },
                });
                showToast(`PDF backup saved as ${filename}`, 'success');
                await logNotification({
                  title: 'Data Backup Completed',
                  message: `Full PDF financial backup saved as ${filename}.`,
                  category: 'system',
                  severity: 'success',
                });
              } catch {
                showToast('Failed to generate PDF backup.', 'error');
              } finally {
                setBackupBusy('');
              }
            }}
            className="btn-primary text-xs"
          >
            {backupBusy === 'pdf' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Backup PDF
          </button>
        </div>
      </div>
    </div>
  );
}
