import {
  Briefcase,
  Car,
  Clapperboard,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Laptop,
  MoreHorizontal,
  Plane,
  RefreshCw,
  ShoppingCart,
  TrendingUp,
  Utensils,
  Zap,
} from 'lucide-react';

const ICON_MAP = {
  Food: Utensils,
  Rent: Home,
  Shopping: ShoppingCart,
  Transportation: Car,
  Electricity: Zap,
  Education: GraduationCap,
  Healthcare: HeartPulse,
  Entertainment: Clapperboard,
  Travel: Plane,
  Salary: Briefcase,
  Freelance: Laptop,
  Business: Laptop,
  Investments: TrendingUp,
  Rental: Home,
  Dividends: TrendingUp,
  Bonus: Gift,
  Gift: Gift,
  Refund: RefreshCw,
  Other: MoreHorizontal,
};

export function CategoryIcon({ category, className = 'h-4 w-4' }) {
  const Icon = ICON_MAP[category] || MoreHorizontal;
  return <Icon className={className} />;
}
