const express = require('express');
const router = express.Router();
const { fetchAndStoreData, checkAndSendAlerts } = require('../services/cronService');

/**
 * POST /api/cron/fetch-weather
 * Called by Vercel Cron every 15 minutes.
 * Secured by CRON_SECRET env variable.
 */
router.post('/fetch-weather', async (req, res) => {
  const authHeader = req.headers['authorization'];
  if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const result = await fetchAndStoreData();
    if (result) {
      await checkAndSendAlerts();
    }
    res.json({ ok: true, timestamp: new Date().toISOString() });
  } catch (error) {
    console.error('Cron job error:', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
