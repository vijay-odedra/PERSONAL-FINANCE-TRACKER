const {
  getDashboardSummaryData,
  getDashboardAnalyticsData,
} = require('../services/analyticsService');

/**
 * GET /api/dashboard/summary
 */
const getSummary = async (req, res, next) => {
  try {
    const { period = 'all_time' } = req.query;
    const summary = await getDashboardSummaryData(req.user._id, { period });
    return res.status(200).json({
      success: true,
      summary,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/dashboard/analytics
 */
const getAnalytics = async (req, res, next) => {
  try {
    const { year, month } = req.query;
    const analytics = await getDashboardAnalyticsData(req.user._id, { year, month });
    return res.status(200).json({
      success: true,
      analytics,
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getSummary,
  getAnalytics,
};
