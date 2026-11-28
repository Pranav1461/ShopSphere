const express = require('express');
const featureFlagService = require('../services/featureFlagService');

const router = express.Router();

/**
 * GET /api/public/flags
 * Returns ONLY the public boolean flags and timestamp required by the storefront.
 */
router.get('/flags', (req, res, next) => {
  try {
    const payload = featureFlagService.getPublicFlags();
    res.set('Cache-Control', 'no-store');
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/public/health
 * Lightweight health endpoint.
 */
router.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'shopsphere' });
});

module.exports = router;
