const express = require('express');
const featureFlagService = require('../services/featureFlagService');

const router = express.Router();

/**
 * GET /api/public/flags
 * Returns ONLY the public boolean flags and timestamp required by the storefront,
 * with ETag support so unchanged polls short-circuit cleanly with HTTP 304.
 */
router.get('/flags', (req, res, next) => {
  try {
    const payload = featureFlagService.getPublicFlags();
    const etag = `W/"${payload.updatedAt || 'init'}"`;
    res.set('Cache-Control', 'no-cache');
    res.set('ETag', etag);

    if (req.get('if-none-match') === etag) {
      return res.status(304).end();
    }

    return res.json(payload);
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/public/flags/stream
 * Server-Sent Events stream pushing public flag updates instantaneously
 * to connected storefront tabs across devices/browsers.
 */
router.get('/flags/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendFlags = (payload) => {
    res.write(`event: flags\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  sendFlags(featureFlagService.getPublicFlags());

  const onUpdate = (payload) => sendFlags(payload);
  featureFlagService.flagEvents.on('updated', onUpdate);

  const heartbeat = setInterval(() => {
    res.write(': keep-alive\n\n');
  }, 25000);
  if (typeof heartbeat.unref === 'function') {
    heartbeat.unref();
  }

  req.on('close', () => {
    clearInterval(heartbeat);
    featureFlagService.flagEvents.off('updated', onUpdate);
  });
});

/**
 * GET /api/public/health
 * Lightweight health endpoint.
 */
router.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'shopsphere' });
});

module.exports = router;
