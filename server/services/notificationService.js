const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const Budget = require('../models/Budget');
const Transaction = require('../models/Transaction');

const CURRENCY_SYMBOLS = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
};

const formatAmt = (amount, currency = 'INR') => {
  const sym = CURRENCY_SYMBOLS[currency] || '₹';
  return `${sym}${Number(amount || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
  })}`;
};

/**
 * Creates a user notification. If dedupeKey is provided and already exists
 * (including soft-deleted ones), avoids duplicating the notification.
 */
const createNotification = async (userId, payload) => {
  const {
    title,
    message,
    category = 'system',
    severity = 'info',
    dedupeKey = null,
    link = null,
    metadata = null,
  } = payload;

  if (dedupeKey) {
    const existing = await Notification.findOne({ user: userId, dedupeKey }).lean();
    if (existing) {
      return null;
    }
  }

  try {
    return await Notification.create({
      user: userId,
      title: String(title || 'Notification').trim(),
      message: String(message || '').trim(),
      category,
      severity,
      dedupeKey: dedupeKey || null,
      link,
      metadata,
    });
  } catch (err) {
    // Ignore duplicate key race conditions when dedupeKey is set
    if (err.code === 11000) {
      return null;
    }
    throw err;
  }
};

/**
 * Evaluates monthly budgets (Overall + Category) for the month of `dateValue`
 * and creates threshold notifications (80%, 100% reached, exceeded).
 */
const evaluateBudgetNotifications = async (userId, dateValue = new Date(), currency = 'INR') => {
  const refDate = dateValue ? new Date(dateValue) : new Date();
  if (Number.isNaN(refDate.getTime())) return [];

  const month = refDate.getUTCMonth() + 1;
  const year = refDate.getUTCFullYear();
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const startDate = new Date(Date.UTC(year, month - 1, 1));
  const endDate = new Date(Date.UTC(year, month, 1));

  const [budgets, expenseAgg] = await Promise.all([
    Budget.find({ user: userObjectId, month, year }).lean(),
    Transaction.aggregate([
      {
        $match: {
          user: userObjectId,
          type: 'expense',
          date: { $gte: startDate, $lt: endDate },
        },
      },
      {
        $group: {
          _id: '$category',
          spent: { $sum: '$amount' },
        },
      },
    ]),
  ]);

  if (!budgets.length) return [];

  const spentByCategory = new Map();
  let totalExpenses = 0;
  expenseAgg.forEach((row) => {
    const val = Number(row.spent.toFixed(2));
    spentByCategory.set(row._id, val);
    totalExpenses += val;
  });
  totalExpenses = Number(totalExpenses.toFixed(2));

  const created = [];

  for (const budget of budgets) {
    const spent =
      budget.category === 'Overall'
        ? totalExpenses
        : spentByCategory.get(budget.category) || 0;

    if (budget.amount <= 0) continue;
    const pct = (spent / budget.amount) * 100;
    const isCategory = budget.category !== 'Overall';
    const scopeLabel = isCategory ? `${budget.category} budget` : 'Monthly overall budget';
    const keyPrefix = `budget:${year}-${month}:${budget.category}:${budget.amount}`;

    if (spent > budget.amount) {
      const overBy = Number((spent - budget.amount).toFixed(2));
      const note = await createNotification(userId, {
        title: isCategory ? 'Category Budget Exceeded' : 'Budget Exceeded',
        message: `${scopeLabel} exceeded by ${formatAmt(overBy, currency)} (spent ${formatAmt(
          spent,
          currency
        )} of ${formatAmt(budget.amount, currency)}).`,
        category: 'budget',
        severity: 'error',
        dedupeKey: `${keyPrefix}:exceeded`,
        link: '/budgets',
        metadata: { category: budget.category, month, year, spent, limit: budget.amount },
      });
      if (note) created.push(note);
    } else if (pct >= 100) {
      const note = await createNotification(userId, {
        title: 'Budget Limit Reached',
        message: `${scopeLabel} has reached 100% of its ${formatAmt(budget.amount, currency)} limit.`,
        category: 'budget',
        severity: 'warning',
        dedupeKey: `${keyPrefix}:reached`,
        link: '/budgets',
        metadata: { category: budget.category, month, year, spent, limit: budget.amount },
      });
      if (note) created.push(note);
    } else if (pct >= 80) {
      const note = await createNotification(userId, {
        title: '80% of Budget Consumed',
        message: `${scopeLabel} is at ${Math.round(pct)}% (${formatAmt(
          spent,
          currency
        )} of ${formatAmt(budget.amount, currency)}).`,
        category: 'budget',
        severity: 'warning',
        dedupeKey: `${keyPrefix}:80pct`,
        link: '/budgets',
        metadata: { category: budget.category, month, year, spent, limit: budget.amount },
      });
      if (note) created.push(note);
    }
  }

  return created;
};

module.exports = {
  createNotification,
  evaluateBudgetNotifications,
  formatAmt,
};
