import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authAPI } from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('finpulse_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('finpulse_token'));
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('finpulse_token')));

  const clearSession = useCallback(() => {
    localStorage.removeItem('finpulse_token');
    localStorage.removeItem('finpulse_user');
    setToken(null);
    setUser(null);
  }, []);

  const persistSession = useCallback((nextToken, nextUser) => {
    localStorage.setItem('finpulse_token', nextToken);
    localStorage.setItem('finpulse_user', JSON.stringify(nextUser));
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  useEffect(() => {
    const verifySession = async () => {
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const { data } = await authAPI.getProfile();
        setUser(data.user);
        localStorage.setItem('finpulse_user', JSON.stringify(data.user));
      } catch {
        clearSession();
      } finally {
        setLoading(false);
      }
    };

    verifySession();
  }, [token, clearSession]);

  useEffect(() => {
    const handleUnauthorized = () => clearSession();
    window.addEventListener('finpulse:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('finpulse:unauthorized', handleUnauthorized);
  }, [clearSession]);

  const login = async (credentials) => {
    const { data } = await authAPI.login(credentials);
    persistSession(data.token, data.user);
    return data;
  };

  const register = async (payload) => {
    const { data } = await authAPI.register(payload);
    persistSession(data.token, data.user);
    return data;
  };

  const loginWithGoogle = async (payload) => {
    const { data } = await authAPI.googleLogin(payload);
    persistSession(data.token, data.user);
    return data;
  };

  const updateProfile = async (payload) => {
    const { data } = await authAPI.updateProfile(payload);
    setUser(data.user);
    localStorage.setItem('finpulse_user', JSON.stringify(data.user));
    return data;
  };

  const refreshProfile = useCallback(async () => {
    const { data } = await authAPI.getProfile();
    setUser(data.user);
    localStorage.setItem('finpulse_user', JSON.stringify(data.user));
    return data.user;
  }, []);

  const logout = useCallback(() => {
    clearSession();
  }, [clearSession]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(token && user),
        login,
        register,
        loginWithGoogle,
        updateProfile,
        refreshProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
};
