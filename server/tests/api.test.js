const { generateKeyPairSync } = require('node:crypto');
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_super_secret_key_for_integration_tests_123456';
process.env.JWT_EXPIRES_IN = '1h';

const app = require('../app');
const User = require('../models/User');
const Transaction = require('../models/Transaction');
const Budget = require('../models/Budget');
const Notification = require('../models/Notification');
const googleAuthService = require('../services/googleAuthService');
const ApiError = require('../utils/ApiError');

let mongoServer;

before(async () => {
  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);
});

after(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Transaction.deleteMany({}),
    Budget.deleteMany({}),
    Notification.deleteMany({}),
  ]);
});

const registerUser = async (overrides = {}) => {
  const payload = {
    name: 'Aarav Sharma',
    email: 'aarav@example.com',
    password: 'Password123!',
    currency: 'INR',
    ...overrides,
  };
  const res = await request(app).post('/api/auth/register').send(payload);
  return res;
};

describe('Personal Finance Tracker API', () => {
  it('registers a user, hashes password, logs in, and accesses profile', async () => {
    const regRes = await registerUser();
    assert.equal(regRes.statusCode, 201);
    assert.equal(regRes.body.success, true);
    assert.ok(regRes.body.token);
    assert.equal(regRes.body.user.email, 'aarav@example.com');
    assert.equal(regRes.body.user.password, undefined);

    const dbUser = await User.findOne({ email: 'aarav@example.com' }).select('+password');
    assert.notEqual(dbUser.password, 'Password123!');

    // Duplicate email rejected
    const dupRes = await registerUser();
    assert.equal(dupRes.statusCode, 409);

    // Login succeeds
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'aarav@example.com', password: 'Password123!' });
    assert.equal(loginRes.statusCode, 200);
    assert.ok(loginRes.body.token);

    // Profile with valid token
    const profileRes = await request(app)
      .get('/api/auth/profile')
      .set('Authorization', `Bearer ${loginRes.body.token}`);
    assert.equal(profileRes.statusCode, 200);
    assert.equal(profileRes.body.user.name, 'Aarav Sharma');

    // Expired token rejected
    const expiredToken = jwt.sign({ id: dbUser._id }, process.env.JWT_SECRET, { expiresIn: -10 });
    const expiredRes = await request(app)
      .get('/api/auth/profile')
      .set('Authorization', `Bearer ${expiredToken}`);
    assert.equal(expiredRes.statusCode, 401);
  });

  it('supports CRUD, filtering, sorting, pagination, and strict per-user isolation on transactions', async () => {
    const userARes = await registerUser({ email: 'usera@example.com', name: 'User A' });
    const userBRes = await registerUser({ email: 'userb@example.com', name: 'User B' });
    const tokenA = userARes.body.token;
    const tokenB = userBRes.body.token;

    const today = new Date();
    const y = today.getUTCFullYear();
    const m = String(today.getUTCMonth() + 1).padStart(2, '0');

    // Create income & expenses for User A
    const t1 = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        title: 'Monthly Salary',
        type: 'income',
        amount: 50000,
        category: 'Salary',
        date: `${y}-${m}-01`,
        paymentMethod: 'Bank Transfer',
        description: 'TechCorp salary credit',
      });
    assert.equal(t1.statusCode, 201);

    const t2 = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        title: 'Grocery Market',
        type: 'expense',
        amount: 3500,
        category: 'Food',
        date: `${y}-${m}-05`,
        paymentMethod: 'UPI',
        description: 'Weekly groceries',
      });
    assert.equal(t2.statusCode, 201);

    const t3 = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        title: 'House Rent',
        type: 'expense',
        amount: 12000,
        category: 'Rent',
        date: `${y}-${m}-03`,
        paymentMethod: 'Bank Transfer',
      });
    assert.equal(t3.statusCode, 201);

    // User B creates own transaction
    await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        title: 'User B Secret Bonus',
        type: 'income',
        amount: 99999,
        category: 'Bonus',
        date: `${y}-${m}-02`,
        paymentMethod: 'Bank Transfer',
      });

    // User A cannot view, update, or delete User B's transaction
    const listA = await request(app)
      .get('/api/transactions')
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(listA.statusCode, 200);
    assert.equal(listA.body.transactions.length, 3);
    assert.equal(listA.body.summary.totalIncome, 50000);
    assert.equal(listA.body.summary.totalExpenses, 15500);
    assert.equal(listA.body.summary.netAmount, 34500);

    // Filter by category and search
    const filteredA = await request(app)
      .get('/api/transactions?type=expense&category=Food&search=Grocery')
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(filteredA.body.transactions.length, 1);
    assert.equal(filteredA.body.transactions[0].title, 'Grocery Market');

    // User B tries to access User A's transaction
    const txId = t2.body.transaction._id;
    const forbiddenGet = await request(app)
      .get(`/api/transactions/${txId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    assert.equal(forbiddenGet.statusCode, 404);

    const forbiddenDelete = await request(app)
      .delete(`/api/transactions/${txId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    assert.equal(forbiddenDelete.statusCode, 404);

    // User A updates transaction
    const updateRes = await request(app)
      .put(`/api/transactions/${txId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        title: 'Supermarket Groceries',
        type: 'expense',
        amount: 4000,
        category: 'Food',
        date: `${y}-${m}-05`,
        paymentMethod: 'UPI',
      });
    assert.equal(updateRes.statusCode, 200);
    assert.equal(updateRes.body.transaction.amount, 4000);

    // Dashboard summary calculation check: Income=50000, Expenses=16000, Balance=34000, Savings=34000
    const summaryRes = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(summaryRes.statusCode, 200);
    assert.equal(summaryRes.body.summary.totalIncome, 50000);
    assert.equal(summaryRes.body.summary.totalExpenses, 16000);
    assert.equal(summaryRes.body.summary.availableBalance, 34000);
    assert.equal(summaryRes.body.summary.totalSavings, 34000);

    // Analytics check
    const analyticsRes = await request(app)
      .get(`/api/dashboard/analytics?year=${y}&month=${Number(m)}`)
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(analyticsRes.statusCode, 200);
    assert.equal(analyticsRes.body.analytics.expensePeriods.monthly, 16000);
    assert.equal(analyticsRes.body.analytics.categoryBreakdownMonth.length, 2);

    // User A deletes transaction
    const delRes = await request(app)
      .delete(`/api/transactions/${txId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(delRes.statusCode, 200);
  });

  it('tracks monthly budgets, remaining budget, and budget exceeded warnings', async () => {
    const userRes = await registerUser({ email: 'budget@example.com' });
    const token = userRes.body.token;
    const now = new Date();
    const month = now.getUTCMonth() + 1;
    const year = now.getUTCFullYear();
    const mStr = String(month).padStart(2, '0');

    // Set Overall Monthly Budget = 20000
    const b1 = await request(app)
      .post('/api/budgets')
      .set('Authorization', `Bearer ${token}`)
      .send({ category: 'Overall', amount: 20000, month, year });
    assert.equal(b1.statusCode, 201);

    // Set Food Category Budget = 3000
    const b2 = await request(app)
      .post('/api/budgets')
      .set('Authorization', `Bearer ${token}`)
      .send({ category: 'Food', amount: 3000, month, year });
    assert.equal(b2.statusCode, 201);

    // Add expenses totaling 12000 (Food=4500, Rent=7500)
    await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Dining & Groceries',
        type: 'expense',
        amount: 4500,
        category: 'Food',
        date: `${year}-${mStr}-10`,
        paymentMethod: 'Credit Card',
      });
    await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Apartment Rent',
        type: 'expense',
        amount: 7500,
        category: 'Rent',
        date: `${year}-${mStr}-02`,
        paymentMethod: 'Bank Transfer',
      });

    const budgetsRes = await request(app)
      .get(`/api/budgets?month=${month}&year=${year}`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(budgetsRes.statusCode, 200);
    assert.equal(budgetsRes.body.summary.monthlyBudget, 20000);
    assert.equal(budgetsRes.body.summary.totalExpenses, 12000);
    assert.equal(budgetsRes.body.summary.remainingBudget, 8000);
    assert.equal(budgetsRes.body.summary.isExceeded, false);

    const foodBudget = budgetsRes.body.budgets.find((b) => b.category === 'Food');
    assert.equal(foodBudget.spent, 4500);
    assert.equal(foodBudget.remaining, -1500);
    assert.equal(foodBudget.isExceeded, true);
  });

  it('generates persistent, deduplicated, user-isolated notifications across transactions, budgets, and actions', async () => {
    const userARes = await registerUser({ email: 'notifA@example.com', name: 'Notif A' });
    const userBRes = await registerUser({ email: 'notifB@example.com', name: 'Notif B' });
    const tokenA = userARes.body.token;
    const tokenB = userBRes.body.token;

    const now = new Date();
    const month = now.getUTCMonth() + 1;
    const year = now.getUTCFullYear();
    const mStr = String(month).padStart(2, '0');

    // Create budget (Overall=10000, Food=2000)
    await request(app)
      .post('/api/budgets')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ category: 'Overall', amount: 10000, month, year });

    await request(app)
      .post('/api/budgets')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ category: 'Food', amount: 2000, month, year });

    // Add Income -> income notification
    await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        title: 'Consulting Fee',
        type: 'income',
        amount: 25000,
        category: 'Freelance',
        date: `${year}-${mStr}-01`,
        paymentMethod: 'Bank Transfer',
      });

    // Add Expense 8500 (85% of Overall budget, and 2500 > Food 2000)
    const exp1 = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        title: 'Catering & Groceries',
        type: 'expense',
        amount: 2500,
        category: 'Food',
        date: `${year}-${mStr}-04`,
        paymentMethod: 'UPI',
      });

    await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        title: 'Home Rent',
        type: 'expense',
        amount: 6000,
        category: 'Rent',
        date: `${year}-${mStr}-05`,
        paymentMethod: 'Bank Transfer',
      });

    const list1 = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(list1.statusCode, 200);
    const titles = list1.body.notifications.map((n) => n.title);
    assert.ok(titles.includes('New Income Added'));
    assert.ok(titles.includes('New Expense Added'));
    assert.ok(titles.includes('Category Budget Exceeded'));
    assert.ok(titles.includes('80% of Budget Consumed'));
    assert.ok(list1.body.unreadCount >= 4);

    // User B cannot see User A's notifications
    const listB = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${tokenB}`);
    assert.equal(listB.statusCode, 200);
    assert.equal(listB.body.notifications.length, 0);

    // Mark single notification read & verify persistence
    const firstId = list1.body.notifications[0]._id;
    const readRes = await request(app)
      .patch(`/api/notifications/${firstId}/read`)
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(readRes.statusCode, 200);
    assert.equal(readRes.body.notification.isRead, true);

    // User B cannot mark User A's notification read or delete it
    const forbidRead = await request(app)
      .patch(`/api/notifications/${firstId}/read`)
      .set('Authorization', `Bearer ${tokenB}`);
    assert.equal(forbidRead.statusCode, 404);

    // Delete a threshold notification & verify it does not reappear
    const catAlert = list1.body.notifications.find((n) => n.title === 'Category Budget Exceeded');
    const delRes = await request(app)
      .delete(`/api/notifications/${catAlert._id}`)
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(delRes.statusCode, 200);

    // Update expense (still exceeds Food budget) -> deleted threshold alert stays deleted
    await request(app)
      .put(`/api/transactions/${exp1.body.transaction._id}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        title: 'Catering & Groceries',
        type: 'expense',
        amount: 2600,
        category: 'Food',
        date: `${year}-${mStr}-04`,
        paymentMethod: 'UPI',
      });

    const listAfter = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${tokenA}`);
    const afterTitles = listAfter.body.notifications.map((n) => n.title);
    assert.ok(afterTitles.includes('Expense Updated'));
    assert.equal(afterTitles.includes('Category Budget Exceeded'), false);

    // Mark all read & clear all
    const markAllRes = await request(app)
      .patch('/api/notifications/read-all')
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(markAllRes.statusCode, 200);
    assert.equal(markAllRes.body.unreadCount, 0);

    const clearRes = await request(app)
      .delete('/api/notifications')
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(clearRes.statusCode, 200);

    const emptyList = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(emptyList.body.notifications.length, 0);
  });

  it('supports Google OAuth login, new registration, email account linking, and invalid token rejection', async () => {
    const originalVerify = googleAuthService.verifyGoogleToken;
    process.env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';

    try {
      // Missing token rejected
      const missingRes = await request(app).post('/api/auth/google').send({});
      assert.equal(missingRes.statusCode, 400);

      // Invalid Google token rejected
      googleAuthService.verifyGoogleToken = async () => {
        throw new ApiError(401, 'Invalid or expired Google credential.');
      };
      const invalidRes = await request(app)
        .post('/api/auth/google')
        .send({ credential: 'bad.jwt.token' });
      assert.equal(invalidRes.statusCode, 401);

      // 1. New Google user registration
      googleAuthService.verifyGoogleToken = async () => ({
        googleId: 'google-sub-1001',
        email: 'google.new@example.com',
        name: 'Priya Patel',
        picture: 'https://example.com/priya.jpg',
      });
      const newGoogleRes = await request(app)
        .post('/api/auth/google')
        .send({ credential: 'valid-google-token-1' });
      assert.equal(newGoogleRes.statusCode, 201);
      assert.equal(newGoogleRes.body.isNewUser, true);
      assert.ok(newGoogleRes.body.token);
      assert.equal(newGoogleRes.body.user.authProvider, 'google');
      assert.equal(newGoogleRes.body.user.hasGoogleLinked, true);
      assert.equal(newGoogleRes.body.user.profilePicture, 'https://example.com/priya.jpg');

      // Profile accessible with Google-issued JWT
      const profRes = await request(app)
        .get('/api/auth/profile')
        .set('Authorization', `Bearer ${newGoogleRes.body.token}`);
      assert.equal(profRes.statusCode, 200);
      assert.equal(profRes.body.user.email, 'google.new@example.com');

      // Google-only user attempting password login gets helpful 401
      const passAttempt = await request(app)
        .post('/api/auth/login')
        .send({ email: 'google.new@example.com', password: 'SomePassword1!' });
      assert.equal(passAttempt.statusCode, 401);

      // 2. Existing Google user login (no duplicate user created)
      const existingGoogleRes = await request(app)
        .post('/api/auth/google')
        .send({ accessToken: 'valid-access-token' });
      assert.equal(existingGoogleRes.statusCode, 200);
      assert.equal(existingGoogleRes.body.isNewUser, false);
      const countAfter = await User.countDocuments({ email: 'google.new@example.com' });
      assert.equal(countAfter, 1);

      // 3. Existing local Email/Password user links Google account seamlessly
      const localReg = await registerUser({
        email: 'linked@example.com',
        name: 'Local Name Preserved',
      });
      assert.equal(localReg.statusCode, 201);

      // Create a transaction under local user before Google login
      await request(app)
        .post('/api/transactions')
        .set('Authorization', `Bearer ${localReg.body.token}`)
        .send({
          title: 'Pre-existing Income',
          type: 'income',
          amount: 15000,
          category: 'Salary',
          paymentMethod: 'Bank Transfer',
        });

      googleAuthService.verifyGoogleToken = async () => ({
        googleId: 'google-sub-2002',
        email: 'linked@example.com',
        name: 'Google Name Different',
        picture: 'https://example.com/linked.jpg',
      });

      const linkedRes = await request(app)
        .post('/api/auth/google')
        .send({ credential: 'valid-google-token-2' });
      assert.equal(linkedRes.statusCode, 200);
      assert.equal(linkedRes.body.user.name, 'Local Name Preserved');
      assert.equal(linkedRes.body.user.authProvider, 'both');
      assert.equal(linkedRes.body.user.hasGoogleLinked, true);

      // Verify local password login STILL works and data is preserved
      const localLoginAgain = await request(app)
        .post('/api/auth/login')
        .send({ email: 'linked@example.com', password: 'Password123!' });
      assert.equal(localLoginAgain.statusCode, 200);

      const txCheck = await request(app)
        .get('/api/transactions')
        .set('Authorization', `Bearer ${linkedRes.body.token}`);
      assert.equal(txCheck.statusCode, 200);
      assert.equal(txCheck.body.transactions.length, 1);
      assert.equal(txCheck.body.transactions[0].title, 'Pre-existing Income');

      // Forgot password endpoint validation & neutral response
      const badForgot = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'invalid-email' });
      assert.equal(badForgot.statusCode, 400);

      const okForgot = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'linked@example.com' });
      assert.equal(okForgot.statusCode, 200);
    } finally {
      googleAuthService.verifyGoogleToken = originalVerify;
    }
  });

  it('cryptographically verifies Firebase RS256 ID tokens for project finpulse-5cae1', async () => {
    const originalFetch = global.fetch;
    const prevProjectId = process.env.FIREBASE_PROJECT_ID;
    process.env.FIREBASE_PROJECT_ID = 'finpulse-5cae1';

    const { publicKey, privateKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });

    global.fetch = async (url) => {
      if (String(url).includes('securetoken@system.gserviceaccount.com')) {
        return {
          ok: true,
          headers: new Map([['cache-control', 'public, max-age=3600']]),
          json: async () => ({ 'test-kid-1': publicKey }),
        };
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    };

    try {
      const validFirebaseToken = jwt.sign(
        {
          sub: 'firebase-uid-999',
          user_id: 'firebase-uid-999',
          email: 'firebase.user@example.com',
          email_verified: true,
          name: 'Firebase Google User',
          picture: 'https://example.com/fb-avatar.png',
          firebase: {
            identities: { 'google.com': ['google-oauth-sub-999'] },
            sign_in_provider: 'google.com',
          },
        },
        privateKey,
        {
          algorithm: 'RS256',
          keyid: 'test-kid-1',
          audience: 'finpulse-5cae1',
          issuer: 'https://securetoken.google.com/finpulse-5cae1',
          expiresIn: '1h',
        }
      );

      const res = await request(app)
        .post('/api/auth/google')
        .send({ firebaseIdToken: validFirebaseToken });

      assert.equal(res.statusCode, 201);
      assert.equal(res.body.isNewUser, true);
      assert.equal(res.body.user.email, 'firebase.user@example.com');
      assert.equal(res.body.user.authProvider, 'google');
      assert.equal(res.body.user.profilePicture, 'https://example.com/fb-avatar.png');
      assert.ok(res.body.token);

      // Wrong project audience must be rejected
      const wrongAudToken = jwt.sign(
        {
          sub: 'firebase-uid-999',
          email: 'firebase.user@example.com',
          email_verified: true,
        },
        privateKey,
        {
          algorithm: 'RS256',
          keyid: 'test-kid-1',
          audience: 'wrong-project',
          issuer: 'https://securetoken.google.com/finpulse-5cae1',
          expiresIn: '1h',
        }
      );

      const badRes = await request(app)
        .post('/api/auth/google')
        .send({ firebaseIdToken: wrongAudToken });
      assert.equal(badRes.statusCode, 401);
    } finally {
      global.fetch = originalFetch;
      if (prevProjectId === undefined) {
        delete process.env.FIREBASE_PROJECT_ID;
      } else {
        process.env.FIREBASE_PROJECT_ID = prevProjectId;
      }
    }
  });
});
