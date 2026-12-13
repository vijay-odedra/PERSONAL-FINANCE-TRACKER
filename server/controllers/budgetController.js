const mongoose = require('mongoose');
const Budget = require('../models/Budget');
const Transaction = require('../models/Transaction');
const ApiError = require('../utils/ApiError');
const { evaluateBudgetNotifications } = require('../services/notificationService');

/**
 * Computes enriched budget metrics for a user in a given month/year.
 */
const buildBudgetReport = async (userId, month, year) => {
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const startDate = new Date(Date.UTC(year, month - 1, 1));
  const endDate = new Date(Date.UTC(year, month, 1));

  const [budgets, expenseAgg] = await Promise.all([
    Budget.find({ user: userObjectId, month, year }).sort({ category: 1 }).lean(),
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
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const spentByCategory = new Map();
  let totalExpenses = 0;
  expenseAgg.forEach((row) => {
    const amount = Number(row.spent.toFixed(2));
    spentByCategory.set(row._id, amount);
    totalExpenses += amount;
  });
  totalExpenses = Number(totalExpenses.toFixed(2));

  const enrichedBudgets = budgets.map((budget) => {
    const spent =
      budget.category === 'Overall'
        ? totalExpenses
        : spentByCategory.get(budget.category) || 0;
    const remaining = Number((budget.amount - spent).toFixed(2));
    const percentageUsed =
      budget.amount > 0 ? Number(((spent / budget.amount) * 100).toFixed(1)) : 0;
    const isExceeded = spent > budget.amount;

    return {
      ...budget,
      spent,
      remaining,
      percentageUsed,
      isExceeded,
    };
  });

  const overallBudgetDoc = enrichedBudgets.find((b) => b.category === 'Overall');
  const categoryBudgets = enrichedBudgets.filter((b) => b.category !== 'Overall');
  const categoryBudgetTotal = categoryBudgets.reduce((acc, b) => acc + b.amount, 0);

  const monthlyBudget = overallBudgetDoc
    ? overallBudgetDoc.amount
    : Number(categoryBudgetTotal.toFixed(2));
  const remainingBudget = Number((monthlyBudget - totalExpenses).toFixed(2));
  const percentageUsed =
    monthlyBudget > 0 ? Number(((totalExpenses / monthlyBudget) * 100).toFixed(1)) : 0;

  return {
    budgets: enrichedBudgets,
    summary: {
      month,
      year,
      monthlyBudget,
      totalExpenses,
      remainingBudget,
      percentageUsed,
      isExceeded: monthlyBudget > 0 && totalExpenses > monthlyBudget,
      hasOverallBudget: Boolean(overallBudgetDoc),
      categorySpending: expenseAgg.map((r) => ({
        category: r._id,
        spent: Number(r.spent.toFixed(2)),
        count: r.count,
      })),
    },
  };
};

/**
 * POST /api/budgets
 */
const createBudget = async (req, res, next) => {
  try {
    const { category = 'Overall', amount, month, year, notes } = req.body;

    const budget = await Budget.create({
      user: req.user._id,
      category,
      amount: Number(amount),
      month: Number(month),
      year: Number(year),
      notes: notes?.trim() || '',
    });

    const report = await buildBudgetReport(req.user._id, budget.month, budget.year);
    await evaluateBudgetNotifications(
      req.user._id,
      new Date(Date.UTC(budget.year, budget.month - 1, 1)),
      req.user.currency || 'INR'
    );

    return res.status(201).json({
      success: true,
      message: 'Budget saved successfully',
      budget,
      ...report,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/budgets
 */
const getBudgets = async (req, res, next) => {
  try {
    const now = new Date();
    const month = Number(req.query.month) || now.getUTCMonth() + 1;
    const year = Number(req.query.year) || now.getUTCFullYear();

    const report = await buildBudgetReport(req.user._id, month, year);

    return res.status(200).json({
      success: true,
      ...report,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT /api/budgets/:id
 */
const updateBudget = async (req, res, next) => {
  try {
    const budget = await Budget.findOne({
      _id: req.params.id,
      user: req.user._id,
    });

    if (!budget) {
      return next(new ApiError(404, 'Budget not found'));
    }

    const { category, amount, month, year, notes } = req.body;
    if (category !== undefined) budget.category = category;
    if (amount !== undefined) budget.amount = Number(amount);
    if (month !== undefined) budget.month = Number(month);
    if (year !== undefined) budget.year = Number(year);
    if (notes !== undefined) budget.notes = notes.trim();

    await budget.save();

    const report = await buildBudgetReport(req.user._id, budget.month, budget.year);
    await evaluateBudgetNotifications(
      req.user._id,
      new Date(Date.UTC(budget.year, budget.month - 1, 1)),
      req.user.currency || 'INR'
    );

    return res.status(200).json({
      success: true,
      message: 'Budget updated successfully',
      budget,
      ...report,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * DELETE /api/budgets/:id
 */
const deleteBudget = async (req, res, next) => {
  try {
    const budget = await Budget.findOneAndDelete({
      _id: req.params.id,
      user: req.user._id,
    });

    if (!budget) {
      return next(new ApiError(404, 'Budget not found'));
    }

    const report = await buildBudgetReport(req.user._id, budget.month, budget.year);
    await evaluateBudgetNotifications(
      req.user._id,
      new Date(Date.UTC(budget.year, budget.month - 1, 1)),
      req.user.currency || 'INR'
    );

    return res.status(200).json({
      success: true,
      message: 'Budget deleted successfully',
      deletedId: budget._id,
      ...report,
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  createBudget,
  getBudgets,
  updateBudget,
  deleteBudget,
};
