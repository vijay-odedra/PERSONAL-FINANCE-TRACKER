import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { notificationAPI } from '../services/api';
import { useAuth } from './AuthContext';

const NotificationContext = createContext(null);

export const NotificationProvider = ({ children }) => {
  const { user, isAuthenticated } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const refreshNotifications = useCallback(async () => {
    if (!isAuthenticated) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    setLoading(true);
    try {
      const { data } = await notificationAPI.getAll({ limit: 50 });
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // Keep last known notifications on transient network error
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated || !user?._id) {
      setNotifications([]);
      setUnreadCount(0);
      return undefined;
    }

    refreshNotifications();

    const intervalId = setInterval(() => {
      refreshNotifications();
    }, 30000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshNotifications();
      }
    };

    window.addEventListener('focus', refreshNotifications);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(intervalId);
      window.removeEventListener('focus', refreshNotifications);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isAuthenticated, user?._id, refreshNotifications]);

  const logNotification = useCallback(
    async ({ title, message, category = 'system', severity = 'info', link = null, metadata = null }) => {
      if (!isAuthenticated) return null;
      try {
        const { data } = await notificationAPI.create({
          title,
          message,
          category,
          severity,
          link,
          metadata,
        });
        if (data.notification) {
          setNotifications((prev) => [data.notification, ...prev]);
          setUnreadCount(data.unreadCount ?? 0);
        }
        return data.notification;
      } catch {
        return null;
      }
    },
    [isAuthenticated]
  );

  const markAsRead = useCallback(async (id) => {
    try {
      const { data } = await notificationAPI.markRead(id);
      setNotifications((prev) =>
        prev.map((item) => (item._id === id ? { ...item, isRead: true } : item))
      );
      if (typeof data.unreadCount === 'number') {
        setUnreadCount(data.unreadCount);
      }
      return true;
    } catch {
      return false;
    }
  }, []);

  const markAllAsRead = useCallback(async () => {
    try {
      await notificationAPI.markAllRead();
      setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
      setUnreadCount(0);
      return true;
    } catch {
      return false;
    }
  }, []);

  const deleteNotification = useCallback(async (id) => {
    try {
      const { data } = await notificationAPI.remove(id);
      setNotifications((prev) => prev.filter((item) => item._id !== id));
      if (typeof data.unreadCount === 'number') {
        setUnreadCount(data.unreadCount);
      }
      return true;
    } catch {
      return false;
    }
  }, []);

  const clearAllNotifications = useCallback(async () => {
    try {
      await notificationAPI.clearAll();
      setNotifications([]);
      setUnreadCount(0);
      return true;
    } catch {
      return false;
    }
  }, []);

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        loading,
        refreshNotifications,
        logNotification,
        markAsRead,
        markAllAsRead,
        deleteNotification,
        clearAllNotifications,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = () => {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotifications must be used inside a NotificationProvider');
  }
  return ctx;
};
