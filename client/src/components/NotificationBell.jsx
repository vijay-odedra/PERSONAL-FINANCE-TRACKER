import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  Check,
  CheckCheck,
  FileText,
  Info,
  Loader2,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useNotifications } from '../context/NotificationContext';
import { useToast } from '../context/ToastContext';

const FILTER_TABS = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'budget', label: 'Budget' },
  { id: 'expense', label: 'Expense' },
  { id: 'income', label: 'Income' },
  { id: 'report', label: 'Reports' },
];

const CATEGORY_ICON_MAP = {
  budget: {
    icon: Wallet,
    classes: 'bg-amber-50 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300',
  },
  expense: {
    icon: TrendingDown,
    classes: 'bg-rose-50 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300',
  },
  income: {
    icon: TrendingUp,
    classes: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300',
  },
  transaction: {
    icon: ArrowLeftRight,
    classes: 'bg-blue-50 text-[#1D6FEB] dark:bg-blue-500/20 dark:text-blue-300',
  },
  report: {
    icon: FileText,
    classes: 'bg-violet-50 text-[#7C3AED] dark:bg-violet-500/20 dark:text-violet-300',
  },
  system: {
    icon: Info,
    classes: 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300',
  },
};

function formatDateTime(dateVal) {
  if (!dateVal) return '';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function NotificationBell() {
  const {
    notifications,
    unreadCount,
    loading,
    refreshNotifications,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    clearAllNotifications,
  } = useNotifications();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('all');
  const [busyId, setBusyId] = useState(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [open]);

  const filteredNotifications = useMemo(() => {
    if (activeTab === 'all') return notifications;
    if (activeTab === 'unread') return notifications.filter((n) => !n.isRead);
    return notifications.filter((n) => n.category === activeTab);
  }, [notifications, activeTab]);

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      refreshNotifications();
    }
  };

  const handleMarkRead = async (e, id) => {
    e.stopPropagation();
    if (busyId) return;
    setBusyId(id);
    const ok = await markAsRead(id);
    setBusyId(null);
    if (!ok) showToast('Could not update notification status.', 'error');
  };

  const handleDelete = async (e, id) => {
    e.stopPropagation();
    if (busyId) return;
    setBusyId(id);
    const ok = await deleteNotification(id);
    setBusyId(null);
    if (!ok) showToast('Could not delete notification.', 'error');
  };

  const handleMarkAll = async () => {
    if (bulkBusy || unreadCount === 0) return;
    setBulkBusy(true);
    const ok = await markAllAsRead();
    setBulkBusy(false);
    if (ok) {
      showToast('All notifications marked as read.', 'success');
    } else {
      showToast('Failed to mark all notifications as read.', 'error');
    }
  };

  const handleClearAll = async () => {
    if (bulkBusy || notifications.length === 0) return;
    setBulkBusy(true);
    const ok = await clearAllNotifications();
    setBulkBusy(false);
    if (ok) {
      showToast('All notifications cleared.', 'success');
    } else {
      showToast('Failed to clear notifications.', 'error');
    }
  };

  const handleItemClick = async (item) => {
    if (!item.isRead) {
      await markAsRead(item._id);
    }
    if (item.link) {
      setOpen(false);
      navigate(item.link);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
        aria-label="Open notifications"
        aria-expanded={open}
        title="Notifications"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white ring-2 ring-white dark:ring-slate-900">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-3 top-[68px] z-50 flex max-h-[80vh] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[400px]">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Notifications
              </h3>
              {unreadCount > 0 && (
                <span className="rounded-full bg-[#EAF2FF] px-2 py-0.5 text-[11px] font-semibold text-[#1D6FEB] dark:bg-brand-600/20 dark:text-brand-300">
                  {unreadCount} new
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleMarkAll}
                disabled={bulkBusy || unreadCount === 0}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-[#1D6FEB] hover:bg-[#EAF2FF] disabled:cursor-not-allowed disabled:opacity-40 dark:text-brand-300 dark:hover:bg-slate-800"
                title="Mark all as read"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
              <button
                type="button"
                onClick={handleClearAll}
                disabled={bulkBusy || notifications.length === 0}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-rose-400 dark:hover:bg-rose-500/10"
                title="Clear all notifications"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear all
              </button>
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-100 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/50">
            {FILTER_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`shrink-0 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  activeTab === tab.id
                    ? 'bg-white text-[#1D6FEB] shadow-sm dark:bg-slate-700 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* List */}
          <div className="flex-1 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
            {loading && notifications.length === 0 ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 className="h-6 w-6 animate-spin text-[#1D6FEB]" />
              </div>
            ) : filteredNotifications.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <Bell className="mx-auto h-7 w-7 text-slate-300 dark:text-slate-600" />
                <p className="mt-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  No notifications here
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Activity alerts for budgets, transactions, and PDF exports appear here.
                </p>
              </div>
            ) : (
              filteredNotifications.map((item) => {
                const catMeta = CATEGORY_ICON_MAP[item.category] || CATEGORY_ICON_MAP.system;
                const IconComp = item.severity === 'error' ? AlertTriangle : catMeta.icon;
                const iconClasses =
                  item.severity === 'error'
                    ? 'bg-rose-50 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300'
                    : catMeta.classes;

                return (
                  <div
                    key={item._id}
                    onClick={() => handleItemClick(item)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') handleItemClick(item);
                    }}
                    className={`flex items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                      !item.isRead
                        ? 'bg-[#EAF2FF]/45 dark:bg-brand-600/10'
                        : 'bg-white dark:bg-slate-900'
                    }`}
                  >
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${iconClasses}`}
                    >
                      <IconComp className="h-4 w-4" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {!item.isRead && (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-[#1D6FEB]" />
                        )}
                        <p
                          className={`truncate text-xs ${
                            !item.isRead
                              ? 'font-bold text-slate-900 dark:text-white'
                              : 'font-medium text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {item.title}
                        </p>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-slate-500 dark:text-slate-400">
                        {item.message}
                      </p>
                      <div className="mt-1.5 flex items-center gap-2 text-[10.5px] text-slate-400">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium capitalize text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {item.category}
                        </span>
                        <span>{formatDateTime(item.createdAt)}</span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {!item.isRead && (
                        <button
                          type="button"
                          onClick={(e) => handleMarkRead(e, item._id)}
                          disabled={busyId === item._id}
                          className="rounded-md p-1 text-slate-400 hover:bg-[#EAF2FF] hover:text-[#1D6FEB] dark:hover:bg-slate-700"
                          title="Mark as read"
                          aria-label="Mark notification as read"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => handleDelete(e, item._id)}
                        disabled={busyId === item._id}
                        className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15"
                        title="Delete notification"
                        aria-label="Delete notification"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
