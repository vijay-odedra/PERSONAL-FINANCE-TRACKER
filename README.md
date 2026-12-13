# FinPulse — Personal Finance Tracker (MERN Full-Stack)

A production-ready **Personal Finance Tracker** built with React, Tailwind CSS, Recharts, Node.js, Express, and MongoDB Atlas. Designed for multi-user security with JWT authentication, real-time analytics, monthly budget tracking, and CSV/PDF report exports.

---

## Core Features

- **Secure Authentication & Data Isolation**: User registration, login, `bcryptjs` password hashing, JWT verification middleware, expired token handling, and strict per-user database query isolation.
- **Financial Dashboard**: Real-time summary cards (`Total Income`, `Total Expenses`, `Available Balance = Total Income - Total Expenses`, `Total Savings = Total Income - Total Expenses`), Monthly Financial Summary, Budget Overview, Recent Transactions, and Quick Actions.
- **Income & Expense Management**: Dedicated modules and modals to add, edit, delete, search, sort, and filter entries by category, type, and date range.
- **Transaction History**: Full ledger with server-side search, sorting, pagination, and multi-criteria filtering.
- **Charts & Analytics (Recharts)**:
  - Category-wise Expense Distribution (Pie Chart)
  - Monthly Income vs Expenses (Bar Chart)
  - 12-Month & 30-Day Financial Trends (Line Chart)
  - Daily, Weekly, Monthly, Yearly, and Category-wise Spending breakdowns
- **Budget Management**: Set overall monthly budgets and category-wise caps, view remaining budget, progress bars, and automatic exceeded-budget alerts.
- **Reports & Export**: Monthly, Yearly, Income, Expense, and Category-wise reports with real **CSV** and **PDF** (`jsPDF` + `jspdf-autotable`) downloads.
- **Responsive UI & Dark Mode**: Seamless mobile drawer navigation, tablet/desktop sidebar, touch-friendly controls, and persistent Light/Dark mode toggle.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18, Vite, Tailwind CSS, React Router DOM, Context API, Axios, Recharts, Lucide Icons, Firebase Auth, jsPDF |
| **Backend** | Node.js, Express.js, RESTful APIs, JWT (`jsonwebtoken`), `bcryptjs`, `google-auth-library`, Helmet, CORS, `express-rate-limit` |
| **Database** | MongoDB Atlas, Mongoose ODM |
| **Testing** | Node Test Runner (`node --test`), Supertest, `mongodb-memory-server` |
| **Deployment** | Frontend on Vercel, Backend on Render/Railway, Database on MongoDB Atlas |

---

## Project Structure

```text
personal-finance-tracker/
├── client/
│   ├── src/
│   │   ├── charts/          # Recharts visualizations (Pie, Bar, Line)
│   │   ├── components/      # Reusable UI components & modals
│   │   ├── context/         # Auth, Theme, and Toast Context providers
│   │   ├── layouts/         # Responsive Sidebar & Topbar layout
│   │   ├── pages/           # Dashboard, Income, Expenses, Budgets, Analytics, Reports, Auth
│   │   ├── services/        # Axios API client & endpoint wrappers
│   │   ├── utils/           # Formatters, constants, CSV/PDF export helpers
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── .env.example
│   ├── vercel.json
│   └── package.json
├── server/
│   ├── config/              # MongoDB connection setup
│   ├── controllers/         # Auth, Transaction, Budget, Dashboard handlers
│   ├── middleware/          # JWT auth guard, validation, central error handler
│   ├── models/              # Mongoose schemas (User, Transaction, Budget)
│   ├── routes/              # Express REST API routers
│   ├── services/            # MongoDB aggregation analytics service
│   ├── tests/               # Integration test suite
│   ├── utils/               # Constants, ApiError, JWT generator
│   ├── app.js
│   ├── server.js
│   ├── .env.example
│   └── package.json
├── render.yaml
├── .gitignore
└── README.md
```

---

## Local Setup & Installation

### 1. Prerequisites
- Node.js v18+ (tested on v24.22.1)
- MongoDB Atlas cluster (or local MongoDB instance)

### 2. Backend Setup

```bash
cd server
npm install
cp .env.example .env
```

Edit `server/.env` with your MongoDB Atlas URI and a strong JWT secret:

```env
PORT=5000
NODE_ENV=development
MONGO_URI=mongodb+srv://<username>:<password>@<cluster-url>/personal_finance_tracker?retryWrites=true&w=majority
JWT_SECRET=your_long_random_secret_key_here
JWT_EXPIRES_IN=7d
FIREBASE_PROJECT_ID=finpulse-5cae1
CLIENT_URL=http://localhost:5173
```

Start the backend API server:

```bash
npm run dev
```

Run backend integration tests (uses an in-memory MongoDB server):

```bash
npm test
```

### 3. Frontend Setup

```bash
cd client
npm install
cp .env.example .env
```

Ensure `client/.env` points to your backend API (or rely on the Vite `/api` proxy in development):

```env
VITE_API_URL=http://localhost:5000/api
VITE_FIREBASE_API_KEY=your_firebase_web_api_key
VITE_FIREBASE_AUTH_DOMAIN=finpulse-5cae1.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=finpulse-5cae1
VITE_FIREBASE_STORAGE_BUCKET=finpulse-5cae1.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=your_messaging_sender_id
VITE_FIREBASE_APP_ID=your_firebase_app_id
```

Start the frontend development server:

```bash
npm run dev
```

Build the production frontend bundle:

```bash
npm run build
```

---

## REST API Endpoints

### Authentication (`/api/auth`)
- `POST /api/auth/register` — Register a new user
- `POST /api/auth/login` — Authenticate with email & password and receive JWT
- `POST /api/auth/google` — Verify Firebase ID token or Google OAuth token, create/link user, and receive JWT
- `POST /api/auth/forgot-password` — Password recovery guidance
- `GET /api/auth/profile` — Get authenticated user profile *(Protected)*
- `PUT /api/auth/profile` — Update user name and currency *(Protected)*

### Notifications (`/api/notifications`) *(All Protected)*
- `GET /api/notifications` — List persistent user notifications and unread count
- `POST /api/notifications` — Record a report or system notification
- `PATCH /api/notifications/:id/read` — Mark single notification as read
- `PATCH /api/notifications/read-all` — Mark all notifications as read
- `DELETE /api/notifications/:id` — Delete single notification
- `DELETE /api/notifications` — Clear all notifications

### Transactions (`/api/transactions`) *(All Protected)*
- `POST /api/transactions` — Create income or expense record
- `GET /api/transactions` — List transactions with search, filters, sorting, and pagination
- `GET /api/transactions/:id` — Get single transaction owned by user
- `PUT /api/transactions/:id` — Update transaction owned by user
- `DELETE /api/transactions/:id` — Delete transaction owned by user

### Budgets (`/api/budgets`) *(All Protected)*
- `POST /api/budgets` — Create monthly overall or category budget
- `GET /api/budgets?month=&year=` — List budgets with real-time spending and remaining metrics
- `PUT /api/budgets/:id` — Update budget owned by user
- `DELETE /api/budgets/:id` — Delete budget owned by user

### Dashboard & Analytics (`/api/dashboard`) *(All Protected)*
- `GET /api/dashboard/summary` — Real-time overview totals, current month summary, and recent transactions
- `GET /api/dashboard/analytics?year=&month=` — Charts & spending period analytics

---

## Deployment Guide

### 1. Database (MongoDB Atlas — Free M0 Cluster)
1. Create a free **M0** cluster (`$0/month`) on [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Create a database user and whitelist network access (`0.0.0.0/0` for Render).
3. Copy the SRV connection string into `MONGO_URI` (with `/personal_finance_tracker` before `?retryWrites=true`).

### 2. Backend (Render — Free Web Service)
1. Connect `https://github.com/vijay-odedra/PERSONAL-FINANCE-TRACKER` to Render (`render.yaml` is included) with **Root Directory** set to `server`, **Build Command** `npm install --omit=dev`, **Start Command** `npm start`, **Health Check Path** `/api/health`, and **Free ($0/month)** plan.
2. Set `NODE_ENV=production`, `MONGO_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN=7d`, `FIREBASE_PROJECT_ID=finpulse-5cae1`, and `CLIENT_URL=https://your-vercel-app.vercel.app`.
3. Deploy and verify `GET /api/health` returns `{ "success": true, "status": "ok" }`.

### 3. Frontend (Vercel — Free Hobby Plan)
1. Import `https://github.com/vijay-odedra/PERSONAL-FINANCE-TRACKER` into Vercel with **Root Directory** set to `client`.
2. Framework Preset: **Vite** (`npm run build`, output directory `dist`).
3. Set `VITE_API_URL=https://your-backend-url.onrender.com/api` and your `VITE_FIREBASE_*` keys (and authorize your Vercel domain in Firebase Console → Authentication → Settings → Authorized domains).
4. `client/vercel.json` is pre-configured to handle client-side React Router paths cleanly.
