const express = require('express');
const { requireAdminApi } = require('../middleware/auth');
const featureFlagService = require('../services/featureFlagService');

const router = express.Router();

router.use(requireAdminApi);

/**
 * GET /api/admin/overview
 * Dynamically calculated overview metrics and recent configuration activity.
 */
router.get('/overview', (req, res, next) => {
  try {
    const overview = featureFlagService.getOverviewStats();
    res.json(overview);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/admin/activity
 * Genuine audit trail of configuration changes with search and filtering.
 */
router.get('/activity', (req, res, next) => {
  try {
    const logs = featureFlagService.getActivityLogs({
      search: req.query.search,
      flagKey: req.query.flagKey,
      actionType: req.query.actionType,
      limit: req.query.limit
    });
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/admin/settings
 * Returns administrator profile details and default feature flag configuration.
 */
router.get('/settings', (req, res, next) => {
  try {
    const defaults = featureFlagService.getDefaultFlagConfig();
    res.json({
      profile: req.adminUser,
      sessionMaxAgeMinutes: 240,
      defaults
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
