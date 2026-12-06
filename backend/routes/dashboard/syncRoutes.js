const express = require('express');
const rateLimit = require('express-rate-limit');
const { fetchAndStoreData, checkAndLogAlerts } = require('../../services/dataService');
const { requireSyncSecret } = require('../../middleware/syncAuth');

const router = express.Router();

const syncLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Sync rate limit exceeded.' },
});

async function runSync(req, res) {
  try {
    const result = await fetchAndStoreData();
    if (result) {
      await checkAndLogAlerts();
    }
    res.json({ ok: true, timestamp: new Date().toISOString() });
  } catch (error) {
    console.error('Sync error:', error);
    res.status(500).json({ error: 'Sync failed' });
  }
}

router.get('/sync', syncLimiter, requireSyncSecret, runSync);
router.post('/sync', syncLimiter, requireSyncSecret, runSync);

module.exports = router;