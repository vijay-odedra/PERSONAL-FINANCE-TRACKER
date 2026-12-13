const Notification = require('../models/Notification');
const {
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_SEVERITIES,
} = require('../models/Notification');
const { createNotification } = require('../services/notificationService');
const ApiError = require('../utils/ApiError');

/**
 * GET /api/notifications
 */
const getNotifications = async (req, res, next) => {
  try {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const filter = {
      user: req.user._id,
      isDeleted: false,
    };

    if (req.query.category && NOTIFICATION_CATEGORIES.includes(req.query.category)) {
      filter.category = req.query.category;
    }
    if (req.query.unreadOnly === 'true') {
      filter.isRead = false;
    }

    const [notifications, unreadCount] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1 }).limit(limit).lean(),
      Notification.countDocuments({
        user: req.user._id,
        isDeleted: false,
        isRead: false,
      }),
    ]);

    return res.status(200).json({
      success: true,
      notifications,
      unreadCount,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/notifications
 * Creates a client-initiated report/system/transaction notification for the authenticated user.
 */
const postNotification = async (req, res, next) => {
  try {
    const { title, message, category = 'system', severity = 'info', link = null, metadata = null } =
      req.body;

    if (!title || !String(title).trim() || !message || !String(message).trim()) {
      return next(new ApiError(400, 'Notification title and message are required'));
    }

    const safeCategory = NOTIFICATION_CATEGORIES.includes(category) ? category : 'system';
    const safeSeverity = NOTIFICATION_SEVERITIES.includes(severity) ? severity : 'info';

    const notification = await createNotification(req.user._id, {
      title: String(title).trim(),
      message: String(message).trim(),
      category: safeCategory,
      severity: safeSeverity,
      link,
      metadata,
    });

    const unreadCount = await Notification.countDocuments({
      user: req.user._id,
      isDeleted: false,
      isRead: false,
    });

    return res.status(201).json({
      success: true,
      notification,
      unreadCount,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PATCH /api/notifications/:id/read
 */
const markNotificationRead = async (req, res, next) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      {
        _id: req.params.id,
        user: req.user._id,
        isDeleted: false,
      },
      { $set: { isRead: true } },
      { new: true }
    );

    if (!notification) {
      return next(new ApiError(404, 'Notification not found'));
    }

    const unreadCount = await Notification.countDocuments({
      user: req.user._id,
      isDeleted: false,
      isRead: false,
    });

    return res.status(200).json({
      success: true,
      notification,
      unreadCount,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PATCH /api/notifications/read-all
 */
const markAllNotificationsRead = async (req, res, next) => {
  try {
    await Notification.updateMany(
      {
        user: req.user._id,
        isDeleted: false,
        isRead: false,
      },
      { $set: { isRead: true } }
    );

    return res.status(200).json({
      success: true,
      unreadCount: 0,
      message: 'All notifications marked as read',
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * DELETE /api/notifications/:id
 * Soft-deletes so deleted notifications (including threshold alerts) do not reappear.
 */
const deleteNotification = async (req, res, next) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      {
        _id: req.params.id,
        user: req.user._id,
        isDeleted: false,
      },
      { $set: { isDeleted: true, isRead: true } },
      { new: true }
    );

    if (!notification) {
      return next(new ApiError(404, 'Notification not found'));
    }

    const unreadCount = await Notification.countDocuments({
      user: req.user._id,
      isDeleted: false,
      isRead: false,
    });

    return res.status(200).json({
      success: true,
      deletedId: notification._id,
      unreadCount,
      message: 'Notification deleted',
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * DELETE /api/notifications
 * Clears all active notifications for the authenticated user.
 */
const clearAllNotifications = async (req, res, next) => {
  try {
    await Notification.updateMany(
      {
        user: req.user._id,
        isDeleted: false,
      },
      { $set: { isDeleted: true, isRead: true } }
    );

    return res.status(200).json({
      success: true,
      unreadCount: 0,
      message: 'All notifications cleared',
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getNotifications,
  postNotification,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
  clearAllNotifications,
};
