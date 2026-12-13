const express = require('express');
const {
  createBudget,
  getBudgets,
  updateBudget,
  deleteBudget,
} = require('../controllers/budgetController');
const { protect } = require('../middleware/authMiddleware');
const { validateBudget } = require('../middleware/validateMiddleware');

const router = express.Router();

router.use(protect);

router.route('/').post(validateBudget, createBudget).get(getBudgets);
router.route('/:id').put(validateBudget, updateBudget).delete(deleteBudget);

module.exports = router;
