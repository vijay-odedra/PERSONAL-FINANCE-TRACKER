import { ArrowDown, ArrowUp } from 'lucide-react';
import { formatCurrency } from '../utils/formatters';

const ACCENT_MAP = {
  blue: {
    iconBg: 'bg-[#1D6FEB] text-white',
    stroke: '#1D6FEB',
    badgeSoft: 'bg-[#EAF2FF] text-[#1D6FEB] dark:bg-blue-500/20 dark:text-blue-300',
  },
  emerald: {
    iconBg: 'bg-[#10B981] text-white',
    stroke: '#10B981',
    badgeSoft: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  },
  amber: {
    iconBg: 'bg-[#F59E0B] text-white',
    stroke: '#F59E0B',
    badgeSoft: 'bg-amber-50 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
  },
  purple: {
    iconBg: 'bg-[#7C3AED] text-white',
    stroke: '#7C3AED',
    badgeSoft: 'bg-violet-50 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300',
  },
  teal: {
    iconBg: 'bg-[#0D9488] text-white',
    stroke: '#0D9488',
    badgeSoft: 'bg-teal-50 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300',
  },
  rose: {
    iconBg: 'bg-[#EF4444] text-white',
    stroke: '#EF4444',
    badgeSoft: 'bg-rose-50 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
  },
  indigo: {
    iconBg: 'bg-[#1D6FEB] text-white',
    stroke: '#1D6FEB',
    badgeSoft: 'bg-[#EAF2FF] text-[#1D6FEB] dark:bg-blue-500/20 dark:text-blue-300',
  },
};

function MiniSparkline({ data = [], stroke = '#1D6FEB' }) {
  if (!Array.isArray(data) || data.length < 2) return null;

  const width = 160;
  const height = 28;
  const padX = 4;
  const padY = 4;

  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;

  const points = data.map((val, idx) => {
    const x = padX + (idx / (data.length - 1)) * (width - padX * 2);
    const y =
      max === min
        ? height / 2
        : height - padY - ((val - min) / range) * (height - padY * 2);
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
  });

  // Smooth quadratic path
  const pathD = points.reduce((acc, pt, i, arr) => {
    if (i === 0) return `M ${pt.x} ${pt.y}`;
    const prev = arr[i - 1];
    const cx = Number(((prev.x + pt.x) / 2).toFixed(1));
    return `${acc} Q ${cx} ${prev.y}, ${cx} ${(prev.y + pt.y) / 2} T ${pt.x} ${pt.y}`;
  }, '');

  const polylineD = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="mt-2.5 h-7 w-full overflow-visible"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d={points.length <= 4 ? polylineD : pathD}
        fill="none"
        stroke={stroke}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {points.map((pt, idx) => (
        <circle
          key={idx}
          cx={pt.x}
          cy={pt.y}
          r="2.2"
          fill={stroke}
          stroke="#ffffff"
          strokeWidth="0.9"
          className="dark:stroke-slate-900"
        />
      ))}
    </svg>
  );
}

export default function SummaryCard({
  title,
  value,
  subtitle,
  icon: Icon,
  accent = 'blue',
  currency = 'INR',
  deltaPct = null,
  invertDelta = false,
  badgeText,
  isCount = false,
  displayValue = null,
  sparklineData = null,
}) {
  const styles = ACCENT_MAP[accent] || ACCENT_MAP.blue;
  const hasDelta = typeof deltaPct === 'number' && !Number.isNaN(deltaPct);
  const isPositive = hasDelta ? deltaPct >= 0 : true;
  const isGood = invertDelta ? !isPositive : isPositive;

  return (
    <div className="glass-card group flex flex-col justify-between p-4 transition-all duration-150 hover:border-slate-300 hover:shadow-md dark:hover:border-slate-700">
      <div className="flex items-center gap-3">
        {Icon && (
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full shadow-sm transition-transform group-hover:scale-105 ${styles.iconBg}`}
          >
            <Icon className="h-[18px] w-[18px]" strokeWidth={2.1} />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11.5px] font-medium text-slate-500 dark:text-slate-400">
            {title}
          </p>
          <p className="mt-0.5 truncate font-display text-[18px] font-bold tracking-tight text-slate-900 tabular-nums dark:text-white">
            {displayValue !== null
              ? displayValue
              : isCount
                ? value
                : formatCurrency(value, currency)}
          </p>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-1.5 text-[11px]">
        {hasDelta ? (
          <span
            className={`inline-flex items-center gap-0.5 font-semibold ${
              isGood
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {isPositive ? (
              <ArrowUp className="h-3 w-3" strokeWidth={2.5} />
            ) : (
              <ArrowDown className="h-3 w-3" strokeWidth={2.5} />
            )}
            {Math.abs(deltaPct)}%
          </span>
        ) : (
          badgeText && (
            <span
              className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${styles.badgeSoft}`}
            >
              {badgeText}
            </span>
          )
        )}
        {subtitle && (
          <span className="truncate text-slate-400 dark:text-slate-400">{subtitle}</span>
        )}
      </div>

      {Array.isArray(sparklineData) && sparklineData.length >= 2 && (
        <MiniSparkline data={sparklineData} stroke={styles.stroke} />
      )}
    </div>
  );
}
