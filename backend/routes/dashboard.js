const express = require('express');
const SpaceWeatherData = require('../models/SpaceWeatherData');
const {
  fetchGoesXraySeries,
  fetchGoesProtonSeries,
  XRAY_BAND,
  PROTON_BAND,
} = require('../services/noaaService');
const { fetchAndStoreData, checkAndSendAlerts } = require('../services/cronService');

const router = express.Router();

const GOES_CACHE_MS = 90 * 1000;
const goesCache = { xray: new Map(), proton: new Map() };

function cacheGet(map, key, fetcher) {
  const now = Date.now();
  const hit = map.get(key);
  if (hit && now - hit.t < GOES_CACHE_MS) return Promise.resolve(hit.data);
  return fetcher().then((data) => {
    map.set(key, { t: now, data });
    return data;
  });
}

const VALID_GOES_WINDOWS = new Set(['6h', '1d', '3d', '7d']);

function parseWindow(query) {
  const w = String(query || '6h').toLowerCase();
  return VALID_GOES_WINDOWS.has(w) ? w : '6h';
}

/**
 * Get latest space weather data for dashboard
 */
router.get('/current', async (req, res) => {
  try {
    const latestData = await SpaceWeatherData.findOne().sort({ timestamp: -1 });

    if (!latestData) {
      return res.json({
        message: 'No data available yet. Data will be fetched automatically.',
        data: null,
      });
    }

    res.json({
      data: {
        timestamp: latestData.timestamp,
        solarWindSpeed: latestData.solarWindSpeed,
        kIndex: latestData.kIndex,
        kpIndex: latestData.kpIndex,
        solarFlares: latestData.solarFlares,
        atmosphericDrag: latestData.atmosphericDrag,
        riskStatus: latestData.riskStatus,
      },
    });
  } catch (error) {
    console.error('Dashboard error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * Get recent space weather data for charts (last 24 hours)
 */
router.get('/recent', async (req, res) => {
  try {
    const hours = parseInt(req.query.hours) || 24;
    const cutoffTime = new Date(Date.now() - hours * 60 * 60 * 1000);

    const recentData = await SpaceWeatherData.find({
      timestamp: { $gte: cutoffTime },
    })
      .sort({ timestamp: 1 })
      .select('timestamp solarWindSpeed kIndex atmosphericDrag riskStatus')
      .limit(100);

    res.json({
      data: recentData,
    });
  } catch (error) {
    console.error('Recent data error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * Proxy: GOES X-ray flux (0.1–0.8 nm), for Recharts (avoids browser CORS to SWPC).
 */
router.get('/goes-xray', async (req, res) => {
  const windowKey = parseWindow(req.query.window);
  try {
    const data = await cacheGet(goesCache.xray, windowKey, () => fetchGoesXraySeries(windowKey));
    res.json({
      data,
      window: windowKey,
      band: XRAY_BAND,
      source: 'NOAA SWPC',
    });
  } catch (error) {
    console.error('GOES X-ray proxy error:', error);
    res.status(502).json({ error: 'Unable to load GOES X-ray data', detail: error.message });
  }
});

/**
 * Proxy: GOES integral proton flux (>=10 MeV).
 */
router.get('/goes-protons', async (req, res) => {
  const windowKey = parseWindow(req.query.window);
  try {
    const data = await cacheGet(goesCache.proton, windowKey, () => fetchGoesProtonSeries(windowKey));
    res.json({
      data,
      window: windowKey,
      band: PROTON_BAND,
      source: 'NOAA SWPC',
    });
  } catch (error) {
    console.error('GOES proton proxy error:', error);
    res.status(502).json({ error: 'Unable to load GOES proton data', detail: error.message });
  }
});

/**
 * Manual sync: fetch latest space weather data from NOAA and store it.
 */
router.post('/sync', authenticate, async (req, res) => {
  try {
    const result = await fetchAndStoreData();
    if (result) {
      await checkAndSendAlerts();
    }
    res.json({ ok: true, timestamp: new Date().toISOString() });
  } catch (error) {
    console.error('Manual sync error:', error);
    res.status(500).json({ error: 'Sync failed', detail: error.message });
  }
});

module.exports = router;

