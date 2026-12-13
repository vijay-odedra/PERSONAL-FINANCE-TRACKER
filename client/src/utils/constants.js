export const INCOME_CATEGORIES = [
  'Salary',
  'Freelance',
  'Business',
  'Investments',
  'Rental',
  'Dividends',
  'Bonus',
  'Gift',
  'Refund',
  'Other',
];

export const EXPENSE_CATEGORIES = [
  'Food',
  'Shopping',
  'Transportation',
  'Rent',
  'Electricity',
  'Education',
  'Healthcare',
  'Entertainment',
  'Travel',
  'Other',
];

export const PAYMENT_METHODS = [
  'UPI',
  'Bank Transfer',
  'Credit Card',
  'Debit Card',
  'Cash',
  'Net Banking',
  'Wallet',
  'Other',
];

export const BUDGET_CATEGORIES = ['Overall', ...EXPENSE_CATEGORIES];

export const CURRENCIES = [
  { code: 'INR', symbol: '₹', label: 'Indian Rupee (₹)' },
  { code: 'USD', symbol: '$', label: 'US Dollar ($)' },
  { code: 'EUR', symbol: '€', label: 'Euro (€)' },
  { code: 'GBP', symbol: '£', label: 'British Pound (£)' },
];

export const CHART_COLORS = [
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#1d6feb',
  '#7c3aed',
  '#0d9488',
  '#ec4899',
  '#6366f1',
  '#14b8a6',
  '#f97316',
];

export const MONTHS = [
  { value: 1, label: 'January', short: 'Jan' },
  { value: 2, label: 'February', short: 'Feb' },
  { value: 3, label: 'March', short: 'Mar' },
  { value: 4, label: 'April', short: 'Apr' },
  { value: 5, label: 'May', short: 'May' },
  { value: 6, label: 'June', short: 'Jun' },
  { value: 7, label: 'July', short: 'Jul' },
  { value: 8, label: 'August', short: 'Aug' },
  { value: 9, label: 'September', short: 'Sep' },
  { value: 10, label: 'October', short: 'Oct' },
  { value: 11, label: 'November', short: 'Nov' },
  { value: 12, label: 'December', short: 'Dec' },
];
