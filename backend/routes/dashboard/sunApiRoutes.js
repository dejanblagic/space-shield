const axios = require('axios');
const { carringtonL0Degrees, carringtonL0Radians } = require('../../utils/solarL0');

const SOLAR_REGIONS_CACHE_MS = 10 * 60 * 1000;
const DONKI_CME_CACHE_MS = 25 * 60 * 1000;
const solarRegionsCache = { data: null, t: 0 };
const donkiCmeCache = { data: null, t: 0 };

function parseHemSourceLocation(s) {
  if (!s || typeof s !== 'string') return null;
  const m = s.trim().match(/^([NS])(\d+)([EW])(\d+)$/i);
  if (!m) return null;
  const lat = (m[1].toUpperCase() === 'S' ? -1 : 1) * parseInt(m[2], 10);
  const lon = (m[3].toUpperCase() === 'W' ? -1 : 1) * parseInt(m[4], 10);
  return { latitude: lat, longitude: lon };
}

function normalizeDonkiCme(c) {
  const analyses = Array.isArray(c.cmeAnalyses) ? c.cmeAnalyses : [];
  const a = analyses.find((x) => x.isMostAccurate) || analyses[0];
  let latitude = a != null && a.latitude != null ? Number(a.latitude) : null;
  let longitude = a != null && a.longitude != null ? Number(a.longitude) : null;
  if (latitude == null && c.sourceLocation) {
    const p = parseHemSourceLocation(c.sourceLocation);
    if (p) {
      latitude = p.latitude;
      longitude = p.longitude;
    }
  }
  const enlilArrival =
    a?.enlilList?.find((e) => e.estimatedShockArrivalTime)?.estimatedShockArrivalTime || null;
  const estimatedShockArrivalTime = enlilArrival || a?.estimatedShockArrivalTime || null;

  let approxArrivalTime = estimatedShockArrivalTime;
  if (!approxArrivalTime && a?.time21_5 && a?.speed > 0) {
    const remainingKm = 134_700_000;
    const travelMs = (remainingKm / a.speed) * 1000;
    approxArrivalTime = new Date(new Date(a.time21_5).getTime() + travelMs).toISOString();
  }

  return {
    id: c.activityID || c.activityId || `cme-${c.startTime}`,
    startTime: c.startTime,
    latitude,
    longitude,
    speed: a != null && a.speed != null ? Number(a.speed) : null,
    halfAngle: a != null && a.halfAngle != null ? Number(a.halfAngle) : 35,
    sourceLocation: c.sourceLocation || null,
    estimatedShockArrivalTime,
    approxArrivalTime,
  };
}

function registerSunApiRoutes(router) {
  router.get('/solar-regions', async (req, res) => {
    try {
      if (solarRegionsCache.data && Date.now() - solarRegionsCache.t < SOLAR_REGIONS_CACHE_MS) {
        return res.json(solarRegionsCache.data);
      }
      const response = await axios.get('https://services.swpc.noaa.gov/json/solar_regions.json', {
        timeout: 12000,
      });
      solarRegionsCache.data = response.data;
      solarRegionsCache.t = Date.now();
      res.json(response.data);
    } catch (err) {
      console.error('Solar regions proxy error:', err.message);
      if (solarRegionsCache.data) return res.json(solarRegionsCache.data);
      res.status(502).json({ error: 'Solar regions data unavailable' });
    }
  });

  router.get('/solar-l0', (req, res) => {
    const d = new Date();
    res.json({
      degrees: carringtonL0Degrees(d),
      radians: carringtonL0Radians(d),
      timestamp: d.toISOString(),
    });
  });

  router.get('/donki-cmes', async (req, res) => {
    try {
      if (donkiCmeCache.data && Date.now() - donkiCmeCache.t < DONKI_CME_CACHE_MS) {
        return res.json(donkiCmeCache.data);
      }
      const end = new Date();
      const start = new Date(end.getTime() - 7 * 86400000);
      const fmt = (dt) => dt.toISOString().slice(0, 10);
      const url = `https://kauai.ccmc.gsfc.nasa.gov/DONKI/WS/get/CME?startDate=${fmt(start)}&endDate=${fmt(end)}`;
      const response = await axios.get(url, { timeout: 45000 });
      const raw = Array.isArray(response.data) ? response.data : [];
      const items = raw
        .map(normalizeDonkiCme)
        .filter((c) => c.latitude != null && c.longitude != null);
      const payload = { items, source: 'NASA DONKI', fetchedAt: new Date().toISOString() };
      donkiCmeCache.data = payload;
      donkiCmeCache.t = Date.now();
      res.json(payload);
    } catch (err) {
      console.error('DONKI CME proxy error:', err.message);
      if (donkiCmeCache.data) return res.json(donkiCmeCache.data);
      res.status(502).json({ error: 'DONKI CME data unavailable' });
    }
  });
}

module.exports = { registerSunApiRoutes };