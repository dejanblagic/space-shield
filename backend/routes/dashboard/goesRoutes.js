const express = require('express');
const {
  fetchGoesXraySeries,
  fetchGoesProtonSeries,
  XRAY_BAND,
  PROTON_BAND,
} = require('../../services/noaaService');
const { goesCache } = require('./cacheState');
const { cacheGet, parseWindow } = require('./helpers');

const router = express.Router();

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
    res.status(502).json({ error: 'Unable to load GOES X-ray data' });
  }
});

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
    res.status(502).json({ error: 'Unable to load GOES proton data' });
  }
});

module.exports = router;