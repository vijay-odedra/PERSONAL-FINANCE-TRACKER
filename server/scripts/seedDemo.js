/**
 * Seeds realistic multi-month transactions and budgets for demo@finpulse.app
 * against the running local API if the demo user has zero transactions.
 */
const API_URL = process.env.API_URL || 'http://localhost:5000/api';

async function apiRequest(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || `Request failed (${res.status})`);
  }
  return data;
}

function makeUtcDate(year, month1Based, day) {
  const m = String(month1Based).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

function shiftMonth(baseYear, baseMonth1Based, deltaMonths) {
  const dt = new Date(Date.UTC(baseYear, baseMonth1Based - 1 + deltaMonths, 1));
  return { year: dt.getUTCFullYear(), month: dt.getUTCMonth() + 1 };
}

async function main() {
  const email = 'demo@finpulse.app';
  const password = 'Demo@1234';

  let auth;
  try {
    auth = await apiRequest('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
  } catch {
    auth = await apiRequest('/auth/register', {
      method: 'POST',
      body: { name: 'Vijay Sharma', email, password, currency: 'INR' },
    });
  }

  const token = auth.token;
  await apiRequest('/auth/profile', {
    method: 'PUT',
    token,
    body: { name: 'Vijay Sharma', currency: 'INR' },
  });

  const existing = await apiRequest('/transactions?limit=20', { token });
  if (existing.pagination?.total >= 6) {
    console.log(`Demo account already has ${existing.pagination.total} transactions. Skipping seed.`);
    return;
  }
  const hasCurrentMonthIncome = (existing.transactions || []).some((t) => t.type === 'income');

  const now = new Date();
  const curY = now.getUTCFullYear();
  const curM = now.getUTCMonth() + 1;

  // Seed previous 5 months
  const historyPlans = [
    { offset: -5, income: 31000, rent: 6500, food: 4200, shopping: 3500 },
    { offset: -4, income: 27500, rent: 6500, food: 3800, shopping: 2800 },
    { offset: -3, income: 31500, rent: 6800, food: 4500, shopping: 3700 },
    { offset: -2, income: 34000, rent: 7000, food: 4800, shopping: 4000 },
    { offset: -1, income: 35500, rent: 5500, food: 3700, shopping: 2800 },
  ];

  const txPayloads = [];

  historyPlans.forEach((plan) => {
    const { year, month } = shiftMonth(curY, curM, plan.offset);
    txPayloads.push(
      {
        title: 'Monthly Salary',
        type: 'income',
        amount: plan.income,
        category: 'Salary',
        date: makeUtcDate(year, month, 2),
        paymentMethod: 'Bank Transfer',
        description: 'Primary monthly salary credit',
      },
      {
        title: 'Apartment Rent',
        type: 'expense',
        amount: plan.rent,
        category: 'Rent',
        date: makeUtcDate(year, month, 5),
        paymentMethod: 'Bank Transfer',
      },
      {
        title: 'Groceries & Dining',
        type: 'expense',
        amount: plan.food,
        category: 'Food',
        date: makeUtcDate(year, month, 12),
        paymentMethod: 'UPI',
      },
      {
        title: 'Lifestyle & Shopping',
        type: 'expense',
        amount: plan.shopping,
        category: 'Shopping',
        date: makeUtcDate(year, month, 18),
        paymentMethod: 'Credit Card',
      }
    );
  });

  // Current month realistic records (Expenses ₹12,750 across categories)
  const todayDay = Math.min(28, now.getUTCDate());
  if (!hasCurrentMonthIncome) {
    txPayloads.push(
      {
        title: 'Salary',
        type: 'income',
        amount: 30000,
        category: 'Salary',
        date: makeUtcDate(curY, curM, Math.max(1, Math.min(todayDay, 18))),
        paymentMethod: 'Bank Transfer',
        description: 'Monthly tech salary credit',
      },
      {
        title: 'Freelance Project',
        type: 'income',
        amount: 10000,
        category: 'Business',
        date: makeUtcDate(curY, curM, Math.max(1, Math.min(todayDay, 10))),
        paymentMethod: 'Bank Transfer',
        description: 'Client UI architecture milestone',
      }
    );
  }
  txPayloads.push(
    {
      title: 'Groceries',
      type: 'expense',
      amount: 3570,
      category: 'Food',
      date: makeUtcDate(curY, curM, Math.max(1, Math.min(todayDay, 16))),
      paymentMethod: 'UPI',
      description: 'Organic produce & household essentials',
    },
    {
      title: 'Apartment Rent',
      type: 'expense',
      amount: 2550,
      category: 'Rent',
      date: makeUtcDate(curY, curM, Math.max(1, Math.min(todayDay, 5))),
      paymentMethod: 'Bank Transfer',
      description: 'Monthly apartment maintenance & rent share',
    },
    {
      title: 'Shopping Mall',
      type: 'expense',
      amount: 2040,
      category: 'Shopping',
      date: makeUtcDate(curY, curM, Math.max(1, Math.min(todayDay, 11))),
      paymentMethod: 'Credit Card',
    },
    {
      title: 'Metro & Cab',
      type: 'expense',
      amount: 1530,
      category: 'Transportation',
      date: makeUtcDate(curY, curM, Math.max(1, Math.min(todayDay, 9))),
      paymentMethod: 'UPI',
    },
    {
      title: 'Electricity Bill',
      type: 'expense',
      amount: 1860,
      category: 'Electricity',
      date: makeUtcDate(curY, curM, Math.max(1, Math.min(todayDay, 14))),
      paymentMethod: 'Net Banking',
    },
    {
      title: 'Movie',
      type: 'expense',
      amount: 1200,
      category: 'Entertainment',
      date: makeUtcDate(curY, curM, Math.max(1, Math.min(todayDay, 8))),
      paymentMethod: 'UPI',
    }
  );

  for (const tx of txPayloads) {
    await apiRequest('/transactions', { method: 'POST', token, body: tx });
  }

  // Create Overall Monthly Budget (₹20,000) & Food Budget (₹5,000)
  const existingBudgets = await apiRequest(`/budgets?month=${curM}&year=${curY}`, { token });
  if ((existingBudgets.budgets || []).length === 0) {
    await apiRequest('/budgets', {
      method: 'POST',
      token,
      body: { category: 'Overall', amount: 20000, month: curM, year: curY, notes: 'Monthly target spending cap' },
    });
    await apiRequest('/budgets', {
      method: 'POST',
      token,
      body: { category: 'Food', amount: 5000, month: curM, year: curY, notes: 'Groceries & dining budget' },
    });
  }

  console.log(`Seeded ${txPayloads.length} transactions and monthly budgets for ${email}.`);
}

main().catch((err) => {
  console.error('Seed error:', err.message);
  process.exit(1);
});
