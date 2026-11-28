const express = require('express');
const { requireAdminApi } = require('../middleware/auth');
const { verifyCsrf } = require('../middleware/csrf');
const featureFlagService = require('../services/featureFlagService');

const router = express.Router();

// Every route here requires a verified administrator session
router.use(requireAdminApi);

/**
 * GET /api/admin/flags
 * Returns all feature flags with metadata, supporting optional search, category, and status query params.
 */
router.get('/', (req, res, next) => {
  try {
    const flags = featureFlagService.getAllFlagsAdmin({
      search: req.query.search,
      category: req.query.category,
      status: req.query.status
    });
    res.json({ flags });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/admin/flags/reset
 * Resets all feature flags to their default values and logs changes.
 */
router.post('/reset', verifyCsrf, (req, res, next) => {
  try {
    const result = featureFlagService.resetAllFlags(req.adminUser);
    res.json({
      message:
        result.changedCount > 0
          ? `Reset ${result.changedCount} feature flag(s) to default values.`
          : 'All feature flags were already set to their default values.',
      changedCount: result.changedCount,
      flags: result.flags
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/admin/flags/:flagKey
 * Updates the enabled state of a single feature flag.
 */
router.patch('/:flagKey', verifyCsrf, (req, res, next) => {
  try {
    if (!req.body || typeof req.body.enabled !== 'boolean') {
      return res.status(400).json({
        error: 'Request body must include a boolean "enabled" property.'
      });
    }

    const result = featureFlagService.updateFlag(
      req.params.flagKey,
      req.body.enabled,
      req.adminUser
    );

    return res.json({
      flag: result.flag,
      flags: result.flags,
      changed: result.changed
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
