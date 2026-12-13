const express = require('express');
const {
  createTransaction,
  getTransactions,
  getTransactionById,
  updateTransaction,
  deleteTransaction,
} = require('../controllers/transactionController');
const { protect } = require('../middleware/authMiddleware');
const { validateTransaction } = require('../middleware/validateMiddleware');

const router = express.Router();

router.use(protect);

router.route('/').post(validateTransaction, createTransaction).get(getTransactions);
router
  .route('/:id')
  .get(getTransactionById)
  .put(validateTransaction, updateTransaction)
  .delete(deleteTransaction);

module.exports = router;
