const mongoose = require('mongoose');
const Transaction = require('../models/Transaction');
const Budget = require('../models/Budget');

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const computePctChange = (current, previous) => {
  if (!previous && !current) return 0;
  if (!previous) return current > 0 ? 100 : -100;
  return Number((((current - previous) / Math.abs(previous)) * 100).toFixed(1));
};

const toTotals = (rows) => {
  const incomeRow = rows.find((r) => r._id === 'income');
  const expenseRow = rows.find((r) => r._id === 'expense');
  const totalIncome = Number((incomeRow?.total || 0).toFixed(2));
  const totalExpenses = Number((expenseRow?.total || 0).toFixed(2));
  const availableBalance = Number((totalIncome - totalExpenses).toFixed(2));
  const totalSavings = Number((totalIncome - totalExpenses).toFixed(2));

  return {
    totalIncome,
    totalExpenses,
    availableBalance,
    totalSavings,
    incomeCount: incomeRow?.count || 0,
    expenseCount: expenseRow?.count || 0,
  };
};

/**
 * Computes overall, period-filtered, and month-over-month financial totals for the dashboard summary.
 */
const getDashboardSummaryData = async (userId, { period = 'all_time' } = {}) => {
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const now = new Date();
  const currentMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const nextMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const prevMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const yearStart = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));

  let periodDateMatch = null;
  if (period === 'this_month') {
    periodDateMatch = { $gte: currentMonthStart, $lt: nextMonthStart };
  } else if (period === 'last_month') {
    periodDateMatch = { $gte: prevMonthStart, $lt: currentMonthStart };
  } else if (period === 'this_year') {
    periodDateMatch = { $gte: yearStart, $lt: nextMonthStart };
  }

  const periodMatchQuery = {
    user: userObjectId,
    ...(periodDateMatch ? { date: periodDateMatch } : {}),
  };

  const [
    overallAgg,
    periodAgg,
    currentMonthAgg,
    prevMonthAgg,
    recentTransactions,
    currentMonthBudgets,
  ] = await Promise.all([
    Transaction.aggregate([
      { $match: { user: userObjectId } },
      { $group: { _id: '$type', total: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]),
    Transaction.aggregate([
      { $match: periodMatchQuery },
      { $group: { _id: '$type', total: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]),
    Transaction.aggregate([
      {
        $match: {
          user: userObjectId,
          date: { $gte: currentMonthStart, $lt: nextMonthStart },
        },
      },
      { $group: { _id: '$type', total: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]),
    Transaction.aggregate([
      {
        $match: {
          user: userObjectId,
          date: { $gte: prevMonthStart, $lt: currentMonthStart },
        },
      },
      { $group: { _id: '$type', total: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]),
    Transaction.find(periodMatchQuery).sort({ date: -1, createdAt: -1 }).limit(8).lean(),
    Budget.find({
      user: userObjectId,
      month: now.getUTCMonth() + 1,
      year: now.getUTCFullYear(),
    }).lean(),
  ]);

  const overall = toTotals(overallAgg);
  const activeTotals = period === 'all_time' ? overall : toTotals(periodAgg);
  const currentMonth = toTotals(currentMonthAgg);
  const prevMonth = toTotals(prevMonthAgg);

  const overallBudget = currentMonthBudgets.find((b) => b.category === 'Overall');
  const categoryBudgetSum = currentMonthBudgets
    .filter((b) => b.category !== 'Overall')
    .reduce((acc, item) => acc + item.amount, 0);

  const monthlyBudgetLimit = overallBudget ? overallBudget.amount : categoryBudgetSum;
  const remainingBudget = Number((monthlyBudgetLimit - currentMonth.totalExpenses).toFixed(2));

  const comparisons = {
    incomeChangePct: computePctChange(currentMonth.totalIncome, prevMonth.totalIncome),
    expenseChangePct: computePctChange(currentMonth.totalExpenses, prevMonth.totalExpenses),
    balanceChangePct: computePctChange(currentMonth.availableBalance, prevMonth.availableBalance),
    savingsChangePct: computePctChange(currentMonth.totalSavings, prevMonth.totalSavings),
  };

  return {
    ...activeTotals,
    overall,
    period,
    comparisons,
    currentMonth: {
      ...currentMonth,
      month: now.getUTCMonth() + 1,
      year: now.getUTCFullYear(),
      monthLabel: `${MONTH_LABELS[now.getUTCMonth()]} ${now.getUTCFullYear()}`,
      monthlyBudget: monthlyBudgetLimit,
      remainingBudget,
      budgetExceeded: monthlyBudgetLimit > 0 && currentMonth.totalExpenses > monthlyBudgetLimit,
    },
    recentTransactions,
  };
};

/**
 * Computes rich analytics datasets for Recharts & Analytics reports.
 */
const getDashboardAnalyticsData = async (userId, { year, month } = {}) => {
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const now = new Date();
  const targetYear = Number(year) || now.getUTCFullYear();
  const targetMonth = month ? Number(month) : now.getUTCMonth() + 1;

  const yearStart = new Date(Date.UTC(targetYear, 0, 1));
  const yearEnd = new Date(Date.UTC(targetYear + 1, 0, 1));

  const monthStart = new Date(Date.UTC(targetYear, targetMonth - 1, 1));
  const monthEnd = new Date(Date.UTC(targetYear, targetMonth, 1));

  const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const tomorrowStart = new Date(todayStart);
  tomorrowStart.setUTCDate(tomorrowStart.getUTCDate() + 1);

  const weekStart = new Date(todayStart);
  weekStart.setUTCDate(weekStart.getUTCDate() - 6);

  const last30Start = new Date(todayStart);
  last30Start.setUTCDate(last30Start.getUTCDate() - 29);

  // Rolling last 6 months up to targetMonth/targetYear (for crisp 6-month comparison bar chart)
  const sixMonthsStart = new Date(Date.UTC(targetYear, targetMonth - 6, 1));

  const [
    monthlyYearBreakdown,
    rollingSixMonthBreakdown,
    categoryExpensesAllTime,
    categoryExpensesMonth,
    dailyExpensesLast30,
    periodStats,
  ] = await Promise.all([
    Transaction.aggregate([
      {
        $match: {
          user: userObjectId,
          date: { $gte: yearStart, $lt: yearEnd },
        },
      },
      {
        $group: {
          _id: { month: { $month: '$date' }, type: '$type' },
          total: { $sum: '$amount' },
        },
      },
    ]),
    Transaction.aggregate([
      {
        $match: {
          user: userObjectId,
          date: { $gte: sixMonthsStart, $lt: monthEnd },
        },
      },
      {
        $group: {
          _id: {
            year: { $year: '$date' },
            month: { $month: '$date' },
            type: '$type',
          },
          total: { $sum: '$amount' },
        },
      },
    ]),
    Transaction.aggregate([
      {
        $match: {
          user: userObjectId,
          type: 'expense',
          date: { $gte: yearStart, $lt: yearEnd },
        },
      },
      {
        $group: {
          _id: '$category',
          amount: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
      { $sort: { amount: -1 } },
    ]),
    Transaction.aggregate([
      {
        $match: {
          user: userObjectId,
          type: 'expense',
          date: { $gte: monthStart, $lt: monthEnd },
        },
      },
      {
        $group: {
          _id: '$category',
          amount: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
      { $sort: { amount: -1 } },
    ]),
    Transaction.aggregate([
      {
        $match: {
          user: userObjectId,
          date: { $gte: last30Start, $lt: tomorrowStart },
        },
      },
      {
        $group: {
          _id: {
            day: { $dateToString: { format: '%Y-%m-%d', date: '$date' } },
            type: '$type',
          },
          total: { $sum: '$amount' },
        },
      },
      { $sort: { '_id.day': 1 } },
    ]),
    Transaction.aggregate([
      {
        $match: {
          user: userObjectId,
          type: 'expense',
          date: { $gte: yearStart, $lt: yearEnd },
        },
      },
      {
        $facet: {
          daily: [
            { $match: { date: { $gte: todayStart, $lt: tomorrowStart } } },
            { $group: { _id: null, total: { $sum: '$amount' } } },
          ],
          weekly: [
            { $match: { date: { $gte: weekStart, $lt: tomorrowStart } } },
            { $group: { _id: null, total: { $sum: '$amount' } } },
          ],
          monthly: [
            { $match: { date: { $gte: monthStart, $lt: monthEnd } } },
            { $group: { _id: null, total: { $sum: '$amount' } } },
          ],
          yearly: [
            { $group: { _id: null, total: { $sum: '$amount' } } },
          ],
        },
      },
    ]),
  ]);

  const monthlySeries = MONTH_LABELS.map((label, idx) => {
    const m = idx + 1;
    const income =
      monthlyYearBreakdown.find((r) => r._id.month === m && r._id.type === 'income')?.total || 0;
    const expense =
      monthlyYearBreakdown.find((r) => r._id.month === m && r._id.type === 'expense')?.total || 0;
    const savings = Number((income - expense).toFixed(2));
    return {
      month: m,
      label,
      income: Number(income.toFixed(2)),
      expense: Number(expense.toFixed(2)),
      savings,
    };
  });

  const lastSixMonthsSeries = [];
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(targetYear, targetMonth - 1 - i, 1));
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    const income =
      rollingSixMonthBreakdown.find(
        (r) => r._id.year === y && r._id.month === m && r._id.type === 'income'
      )?.total || 0;
    const expense =
      rollingSixMonthBreakdown.find(
        (r) => r._id.year === y && r._id.month === m && r._id.type === 'expense'
      )?.total || 0;
    lastSixMonthsSeries.push({
      year: y,
      month: m,
      label: MONTH_LABELS[m - 1],
      income: Number(income.toFixed(2)),
      expense: Number(expense.toFixed(2)),
      savings: Number((income - expense).toFixed(2)),
    });
  }

  const dailyMap = new Map();
  for (let i = 0; i < 30; i += 1) {
    const d = new Date(last30Start);
    d.setUTCDate(last30Start.getUTCDate() + i);
    const key = d.toISOString().slice(0, 10);
    dailyMap.set(key, { date: key, label: key.slice(5), income: 0, expense: 0 });
  }
  dailyExpensesLast30.forEach((row) => {
    const entry = dailyMap.get(row._id.day);
    if (entry) {
      entry[row._id.type] = Number(row.total.toFixed(2));
    }
  });

  const statsDoc = periodStats[0] || {};
  const expensePeriods = {
    daily: Number((statsDoc.daily?.[0]?.total || 0).toFixed(2)),
    weekly: Number((statsDoc.weekly?.[0]?.total || 0).toFixed(2)),
    monthly: Number((statsDoc.monthly?.[0]?.total || 0).toFixed(2)),
    yearly: Number((statsDoc.yearly?.[0]?.total || 0).toFixed(2)),
  };

  const formatCategoryRows = (rows) => {
    const total = rows.reduce((sum, r) => sum + r.amount, 0);
    return rows.map((r) => ({
      category: r._id,
      amount: Number(r.amount.toFixed(2)),
      count: r.count,
      percentage: total > 0 ? Number(((r.amount / total) * 100).toFixed(1)) : 0,
    }));
  };

  return {
    year: targetYear,
    month: targetMonth,
    monthlySeries,
    lastSixMonthsSeries,
    dailySeries: Array.from(dailyMap.values()),
    categoryBreakdownYear: formatCategoryRows(categoryExpensesAllTime),
    categoryBreakdownMonth: formatCategoryRows(categoryExpensesMonth),
    expensePeriods,
  };
};

module.exports = {
  getDashboardSummaryData,
  getDashboardAnalyticsData,
};
