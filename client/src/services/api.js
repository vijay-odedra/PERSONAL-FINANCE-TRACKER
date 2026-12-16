
import axios from 'axios';

// Production API URL from Vercel Environment Variables
const API_BASE_URL = (
  import.meta.env.VITE_API_URL ||
  'https://personal-finance-tracker-3-vafy.onrender.com/api'
).replace(/\/+$/, '');

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30000,
});

// Attach authentication token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('finpulse_token');

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// Handle API errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const requestUrl = error.config?.url || '';

      const isAuthAttempt =
        requestUrl.includes('/auth/login') ||
        requestUrl.includes('/auth/register');

      if (!isAuthAttempt) {
        localStorage.removeItem('finpulse_token');
        localStorage.removeItem('finpulse_user');

        window.dispatchEvent(
          new CustomEvent('finpulse:unauthorized')
        );
      }
    }

    console.error(
      'FinPulse API Error:',
      error.response?.data || error.message
    );

    return Promise.reject(error);
  }
);

// Authentication APIs
export const authAPI = {
  register: (payload) => api.post('/auth/register', payload),
  login: (payload) => api.post('/auth/login', payload),
  forgotPassword: (payload) =>
    api.post('/auth/forgot-password', payload),
  getProfile: () => api.get('/auth/profile'),
  updateProfile: (payload) =>
    api.put('/auth/profile', payload),
};

// Transaction APIs
export const transactionAPI = {
  getAll: (params) => api.get('/transactions', { params }),
  getById: (id) => api.get(`/transactions/${id}`),
  create: (payload) => api.post('/transactions', payload),
  update: (id, payload) =>
    api.put(`/transactions/${id}`, payload),
  remove: (id) => api.delete(`/transactions/${id}`),
};

// Budget APIs
export const budgetAPI = {
  getAll: (params) => api.get('/budgets', { params }),
  create: (payload) => api.post('/budgets', payload),
  update: (id, payload) =>
    api.put(`/budgets/${id}`, payload),
  remove: (id) => api.delete(`/budgets/${id}`),
};

// Dashboard APIs
export const dashboardAPI = {
  getSummary: (params) =>
    api.get('/dashboard/summary', { params }),
  getAnalytics: (params) =>
    api.get('/dashboard/analytics', { params }),
};

// Notification APIs
export const notificationAPI = {
  getAll: (params) => api.get('/notifications', { params }),
  create: (payload) => api.post('/notifications', payload),
  markRead: (id) =>
    api.patch(`/notifications/${id}/read`),
  markAllRead: () => api.patch('/notifications/read-all'),
  remove: (id) => api.delete(`/notifications/${id}`),
  clearAll: () => api.delete('/notifications'),
};

export default api;
