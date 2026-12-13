const mongoose = require('mongoose');
const Transaction = require('../models/Transaction');
const ApiError = require('../utils/ApiError');
const {
  createNotification,
  evaluateBudgetNotifications,
  formatAmt,
} = require('../services/notificationService');

/**
 * Helper to parse safe regex for search queries.
 */
const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * POST /api/transactions
 */
const createTransaction = async (req, res, next) => {
  try {
    const { title, type, amount, category, date, paymentMethod, description, notes } = req.body;

    const transaction = await Transaction.create({
      user: req.user._id,
      title: title.trim(),
      type,
      amount: Number(amount),
      category,
      date: date ? new Date(date) : new Date(),
      paymentMethod: paymentMethod || 'UPI',
      description: description?.trim() || '',
      notes: notes?.trim() || '',
    });

    const currency = req.user.currency || 'INR';
    const isIncome = transaction.type === 'income';
    await createNotification(req.user._id, {
      title: isIncome ? 'New Income Added' : 'New Expense Added',
      message: `${transaction.title} (${formatAmt(transaction.amount, currency)}) recorded in ${transaction.category}.`,
      category: isIncome ? 'income' : 'expense',
      severity: 'success',
      link: isIncome ? '/income' : '/expenses',
      metadata: { transactionId: transaction._id, amount: transaction.amount },
    });

    if (!isIncome) {
      await evaluateBudgetNotifications(req.user._id, transaction.date, currency);
    }

    return res.status(201).json({
      success: true,
      message: `${type === 'income' ? 'Income' : 'Expense'} added successfully`,
      transaction,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/transactions
 */
const getTransactions = async (req, res, next) => {
  try {
    const {
      type,
      category,
      paymentMethod,
      search,
      startDate,
      endDate,
      month,
      year,
      sortBy = 'date',
      sortOrder = 'desc',
      page = 1,
      limit = 20,
    } = req.query;

    const query = { user: new mongoose.Types.ObjectId(req.user._id) };

    if (type && ['income', 'expense'].includes(type)) {
      query.type = type;
    }

    if (category && category !== 'All') {
      query.category = category;
    }

    if (paymentMethod && paymentMethod !== 'All') {
      query.paymentMethod = paymentMethod;
    }

    if (month && year) {
      const m = Number(month);
      const y = Number(year);
      if (Number.isInteger(m) && Number.isInteger(y) && m >= 1 && m <= 12) {
        query.date = {
          $gte: new Date(Date.UTC(y, m - 1, 1)),
          $lt: new Date(Date.UTC(y, m, 1)),
        };
      }
    } else if (year && !startDate && !endDate) {
      const y = Number(year);
      if (Number.isInteger(y)) {
        query.date = {
          $gte: new Date(Date.UTC(y, 0, 1)),
          $lt: new Date(Date.UTC(y + 1, 0, 1)),
        };
      }
    }

    if (startDate || endDate) {
      query.date = {};
      if (startDate) {
        const parsedStart = new Date(startDate);
        if (!Number.isNaN(parsedStart.getTime())) {
          query.date.$gte = parsedStart;
        }
      }
      if (endDate) {
        const parsedEnd = new Date(endDate);
        if (!Number.isNaN(parsedEnd.getTime())) {
          // Include full end day if date-only string provided
          if (/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
            parsedEnd.setUTCHours(23, 59, 59, 999);
          }
          query.date.$lte = parsedEnd;
        }
      }
      if (startDate && endDate && query.date.$gte && query.date.$lte && query.date.$gte > query.date.$lte) {
        return next(new ApiError(400, 'Start date cannot be later than end date'));
      }
      if (Object.keys(query.date).length === 0) {
        delete query.date;
      }
    }

    if (search && search.trim()) {
      const regex = new RegExp(escapeRegex(search.trim()), 'i');
      query.$or = [
        { title: regex },
        { category: regex },
        { paymentMethod: regex },
        { description: regex },
        { notes: regex },
      ];
    }

    const allowedSortFields = ['date', 'amount', 'title', 'category', 'createdAt'];
    const sortField = allowedSortFields.includes(sortBy) ? sortBy : 'date';
    const order = sortOrder === 'asc' ? 1 : -1;
    const sortOptions = { [sortField]: order, createdAt: -1 };

    const parsedPage = Math.max(1, Number(page) || 1);
    const parsedLimit = Math.min(1000, Math.max(1, Number(limit) || 20));
    const skip = (parsedPage - 1) * parsedLimit;

    const [transactions, total, totalsAgg] = await Promise.all([
      Transaction.find(query).sort(sortOptions).skip(skip).limit(parsedLimit).lean(),
      Transaction.countDocuments(query),
      Transaction.aggregate([
        { $match: query },
        {
          $group: {
            _id: '$type',
            total: { $sum: '$amount' },
          },
        },
      ]),
    ]);

    const totalIncome = Number(
      (totalsAgg.find((row) => row._id === 'income')?.total || 0).toFixed(2)
    );
    const totalExpenses = Number(
      (totalsAgg.find((row) => row._id === 'expense')?.total || 0).toFixed(2)
    );

    return res.status(200).json({
      success: true,
      transactions,
      pagination: {
        total,
        page: parsedPage,
        limit: parsedLimit,
        totalPages: Math.max(1, Math.ceil(total / parsedLimit)),
      },
      summary: {
        totalIncome,
        totalExpenses,
        netAmount: Number((totalIncome - totalExpenses).toFixed(2)),
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/transactions/:id
 */
const getTransactionById = async (req, res, next) => {
  try {
    const transaction = await Transaction.findOne({
      _id: req.params.id,
      user: req.user._id,
    });

    if (!transaction) {
      return next(new ApiError(404, 'Transaction not found'));
    }

    const currency = req.user.currency || 'INR';
    const isIncome = transaction.type === 'income';
    await createNotification(req.user._id, {
      title: isIncome ? 'Income Deleted' : 'Expense Deleted',
      message: `Removed "${transaction.title}" (${formatAmt(transaction.amount, currency)}) from ${transaction.category}.`,
      category: isIncome ? 'transaction' : 'expense',
      severity: 'info',
      link: '/transactions',
      metadata: { transactionId: transaction._id },
    });

    return res.status(200).json({
      success: true,
      transaction,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT /api/transactions/:id
 */
const updateTransaction = async (req, res, next) => {
  try {
    const transaction = await Transaction.findOne({
      _id: req.params.id,
      user: req.user._id,
    });

    if (!transaction) {
      return next(new ApiError(404, 'Transaction not found'));
    }

    const { title, type, amount, category, date, paymentMethod, description, notes } = req.body;

    if (title !== undefined) transaction.title = title.trim();
    if (type !== undefined) transaction.type = type;
    if (amount !== undefined) transaction.amount = Number(amount);
    if (category !== undefined) transaction.category = category;
    if (date !== undefined) transaction.date = new Date(date);
    if (paymentMethod !== undefined) transaction.paymentMethod = paymentMethod;
    if (description !== undefined) transaction.description = description.trim();
    if (notes !== undefined) transaction.notes = notes.trim();

    await transaction.save();

    const currency = req.user.currency || 'INR';
    const isIncome = transaction.type === 'income';
    await createNotification(req.user._id, {
      title: isIncome ? 'Income Updated' : 'Expense Updated',
      message: `Updated "${transaction.title}" to ${formatAmt(transaction.amount, currency)} (${transaction.category}).`,
      category: isIncome ? 'income' : 'expense',
      severity: 'info',
      link: isIncome ? '/income' : '/expenses',
      metadata: { transactionId: transaction._id, amount: transaction.amount },
    });

    if (!isIncome) {
      await evaluateBudgetNotifications(req.user._id, transaction.date, currency);
    }

    return res.status(200).json({
      success: true,
      message: 'Transaction updated successfully',
      transaction,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * DELETE /api/transactions/:id
 */
const deleteTransaction = async (req, res, next) => {
  try {
    const transaction = await Transaction.findOneAndDelete({
      _id: req.params.id,
      user: req.user._id,
    });

    if (!transaction) {
      return next(new ApiError(404, 'Transaction not found'));
    }

    const currency = req.user.currency || 'INR';
    const isIncome = transaction.type === 'income';
    await createNotification(req.user._id, {
      title: isIncome ? 'Income Deleted' : 'Expense Deleted',
      message: `Removed "${transaction.title}" (${formatAmt(transaction.amount, currency)}) from ${transaction.category}.`,
      category: isIncome ? 'transaction' : 'expense',
      severity: 'info',
      link: '/transactions',
      metadata: { transactionId: transaction._id },
    });

    return res.status(200).json({
      success: true,
      message: 'Transaction deleted successfully',
      deletedId: transaction._id,
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  createTransaction,
  getTransactions,
  getTransactionById,
  updateTransaction,
  deleteTransaction,
};
