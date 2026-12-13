import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  BarChart3,
  ChevronDown,
  Database,
  FileBarChart2,
  Home,
  Info,
  LogOut,
  Menu,
  Moon,
  Plus,
  Settings,
  Sun,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import NotificationBell from '../components/NotificationBell';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: Home },
  { to: '/income', label: 'Income', icon: TrendingUp },
  { to: '/expenses', label: 'Expenses', icon: TrendingDown },
  { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
  { to: '/budgets', label: 'Budgets', icon: Wallet },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/reports', label: 'Reports', icon: FileBarChart2 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'FP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const initials = getInitials(user?.name);
  const currency = user?.currency || 'INR';

  const handleLogout = () => {
    setProfileMenuOpen(false);
    logout();
    navigate('/login');
  };

  const SidebarNav = ({ onNavigate }) => (
    <div className="flex h-full flex-col justify-between px-3 py-4">
      <nav className="space-y-1">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-[13px] transition-all ${
                isActive
                  ? 'bg-[#EAF2FF] font-semibold text-[#1D6FEB] dark:bg-brand-600/20 dark:text-brand-300'
                  : 'font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Icon
                  className={`h-[17px] w-[17px] shrink-0 ${
                    isActive
                      ? 'text-[#1D6FEB] dark:text-brand-300'
                      : 'text-slate-400 dark:text-slate-400'
                  }`}
                />
                <span>{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Bottom User Card (matching reference sidebar footer card) */}
      <div className="relative pt-4">
        {profileMenuOpen && (
          <div className="absolute bottom-full left-0 right-0 z-30 mb-2 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-800">
            <Link
              to="/settings"
              onClick={() => {
                setProfileMenuOpen(false);
                onNavigate?.();
              }}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Settings className="h-3.5 w-3.5 text-slate-400" />
              Account &amp; Currency
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setProfileMenuOpen((p) => !p)}
          className="flex w-full items-center justify-between gap-2.5 rounded-xl border border-slate-200/90 bg-slate-50/70 px-3 py-2.5 text-left transition-colors hover:border-slate-300 hover:bg-slate-100/70 dark:border-slate-800 dark:bg-slate-800/60 dark:hover:border-slate-700"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            {user?.profilePicture && !avatarFailed ? (
              <img
                src={user.profilePicture}
                alt={user?.name || 'User avatar'}
                onError={() => setAvatarFailed(true)}
                referrerPolicy="no-referrer"
                className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-slate-200 dark:ring-slate-700"
              />
            ) : (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E0ECFF] text-xs font-bold text-[#1D6FEB] dark:bg-brand-600/25 dark:text-brand-300">
                {initials}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                {user?.name || 'FinPulse User'}
              </p>
              <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                {user?.email || 'personal_finance'}
              </p>
            </div>
          </div>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="erp-backdrop flex min-h-screen flex-col text-slate-900 dark:text-slate-100">
      {/* Top Full-Width White Header Bar */}
      <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-slate-200/90 bg-white px-4 dark:border-slate-800 dark:bg-slate-900 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 lg:hidden"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <Link to="/dashboard" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-[#0F2C59] via-[#1D6FEB] to-[#3B82F6] text-white shadow-sm">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4">
                <path d="M4 17V7l6 6 4-4 6 8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-1 font-display text-[17px] font-extrabold tracking-tight text-[#0F2C59] dark:text-white">
                <span>FIN</span>
                <span className="text-[#1D6FEB] dark:text-brand-400">PULSE</span>
              </div>
              <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                Personal Finance Suite
              </p>
            </div>
          </Link>
        </div>

        {/* Right Header Utilities */}
        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            to="/transactions"
            className="hidden items-center gap-1.5 rounded-lg bg-[#1D6FEB] px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#175CD3] sm:inline-flex"
          >
            <Plus className="h-3.5 w-3.5" />
            New Entry
          </Link>

          <NotificationBell />

          <button
            type="button"
            onClick={toggleTheme}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            aria-label="Toggle color theme"
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          </button>

          <div className="hidden items-center gap-1.5 border-l border-slate-200 pl-3 dark:border-slate-700 md:flex">
            <span className="font-display text-sm font-extrabold tracking-tight text-[#6D4AFF] dark:text-brand-300">
              finpulse
            </span>
            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {currency}
            </span>
          </div>
        </div>
      </header>

      {/* Body Wrapper: Sidebar + Main Content */}
      <div className="flex flex-1">
        {/* Desktop Sidebar */}
        <aside className="glass-sidebar sticky top-16 hidden h-[calc(100vh-4rem)] w-[228px] shrink-0 lg:block">
          <SidebarNav />
        </aside>

        {/* Mobile Drawer */}
        {sidebarOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
              onClick={() => setSidebarOpen(false)}
            />
            <aside className="relative z-50 flex w-64 max-w-[82vw] flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800">
                <span className="font-display text-base font-extrabold text-[#0F2C59] dark:text-white">
                  FIN<span className="text-[#1D6FEB]">PULSE</span>
                </span>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                  aria-label="Close navigation menu"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">
                <SidebarNav onNavigate={() => setSidebarOpen(false)} />
              </div>
            </aside>
          </div>
        )}

        {/* Main Canvas + Status Footer */}
        <div className="flex min-w-0 flex-1 flex-col justify-between">
          <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6 lg:px-7">
            <Outlet />
          </main>

          {/* Bottom Enterprise Status Bar (matching reference bottom bar) */}
          <footer className="mt-4 border-t border-slate-200/80 bg-white/85 px-4 py-2.5 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/85 sm:px-6">
            <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex flex-wrap items-center gap-6">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <div>
                    <span className="block text-[10px] text-slate-400">System Status</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      Live &amp; Synced
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Database className="h-3.5 w-3.5 text-[#1D6FEB]" />
                  <div>
                    <span className="block text-[10px] text-slate-400">Database</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      personal_finance_tracker
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6">
                <Link to="/settings" className="hover:text-[#1D6FEB]">
                  <span className="block text-[10px] text-slate-400">Active Currency</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {currency}
                  </span>
                </Link>

                <div className="flex items-center gap-2">
                  <Info className="h-3.5 w-3.5 text-slate-400" />
                  <div>
                    <span className="block text-[10px] text-slate-400">Version</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      FinPulse 2.0
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}
