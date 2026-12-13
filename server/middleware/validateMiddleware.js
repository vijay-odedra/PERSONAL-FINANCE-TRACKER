const ApiError = require('../utils/ApiError');
const {
  INCOME_CATEGORIES,
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  TRANSACTION_TYPES,
} = require('../utils/constants');
const { BUDGET_CATEGORIES } = require('../models/Budget');

const isValidEmail = (email) => typeof email === 'string' && /^\S+@\S+\.\S+$/.test(email.trim());

const validateRegister = (req, res, next) => {
  const { name, email, password } = req.body;
  const errors = [];

  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    errors.push({ field: 'name', message: 'Name must be at least 2 characters' });
  }
  if (!isValidEmail(email)) {
    errors.push({ field: 'email', message: 'Please provide a valid email address' });
  }
  if (!password || typeof password !== 'string' || password.length < 6) {
    errors.push({ field: 'password', message: 'Password must be at least 6 characters' });
  }

  if (errors.length > 0) {
    return next(new ApiError(400, errors[0].message, errors));
  }
  return next();
};

const validateLogin = (req, res, next) => {
  const { email, password } = req.body;
  const errors = [];

  if (!isValidEmail(email)) {
    errors.push({ field: 'email', message: 'Please provide a valid email address' });
  }
  if (!password || typeof password !== 'string') {
    errors.push({ field: 'password', message: 'Password is required' });
  }

  if (errors.length > 0) {
    return next(new ApiError(400, errors[0].message, errors));
  }
  return next();
};

const validateTransaction = (req, res, next) => {
  const { title, type, amount, category, date, paymentMethod } = req.body;
  const errors = [];

  if (!title || typeof title !== 'string' || !title.trim()) {
    errors.push({ field: 'title', message: 'Transaction title is required' });
  }
  if (!TRANSACTION_TYPES.includes(type)) {
    errors.push({ field: 'type', message: 'Transaction type must be income or expense' });
  }

  const parsedAmount = Number(amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
    errors.push({ field: 'amount', message: 'Amount must be a positive number' });
  }

  if (type === 'income' && !INCOME_CATEGORIES.includes(category)) {
    errors.push({ field: 'category', message: 'Please select a valid income category' });
  }
  if (type === 'expense' && !EXPENSE_CATEGORIES.includes(category)) {
    errors.push({ field: 'category', message: 'Please select a valid expense category' });
  }

  if (date && Number.isNaN(new Date(date).getTime())) {
    errors.push({ field: 'date', message: 'Please provide a valid transaction date' });
  }

  if (paymentMethod && !PAYMENT_METHODS.includes(paymentMethod)) {
    errors.push({ field: 'paymentMethod', message: 'Please select a valid payment method' });
  }

  if (errors.length > 0) {
    return next(new ApiError(400, errors[0].message, errors));
  }
  return next();
};

const validateBudget = (req, res, next) => {
  const { category = 'Overall', amount, month, year } = req.body;
  const errors = [];

  if (!BUDGET_CATEGORIES.includes(category)) {
    errors.push({ field: 'category', message: 'Invalid budget category' });
  }

  const parsedAmount = Number(amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount < 1) {
    errors.push({ field: 'amount', message: 'Budget amount must be at least 1' });
  }

  const parsedMonth = Number(month);
  if (!Number.isInteger(parsedMonth) || parsedMonth < 1 || parsedMonth > 12) {
    errors.push({ field: 'month', message: 'Month must be an integer between 1 and 12' });
  }

  const parsedYear = Number(year);
  if (!Number.isInteger(parsedYear) || parsedYear < 2000 || parsedYear > 2100) {
    errors.push({ field: 'year', message: 'Year must be a valid 4-digit year' });
  }

  if (errors.length > 0) {
    return next(new ApiError(400, errors[0].message, errors));
  }
  return next();
};

module.exports = {
  validateRegister,
  validateLogin,
  validateTransaction,
  validateBudget,
};
