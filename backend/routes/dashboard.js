const express = require('express');
const axios = require('axios');
const sharp = require('sharp');

// 10 MB — reject upstream images larger than this to prevent memory exhaustion
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const SpaceWeatherData = require('../models/SpaceWeatherData');
const {
  fetchGoesXraySeries,
  fetchGoesProtonSeries,
  XRAY_BAND,
  PROTON_BAND,
} = require('../services/noaaService');
const { fetchAndStoreData, checkAndLogAlerts } = require('../services/dataService');

const router = express.Router();

// Feature gate: keep Sun-only endpoints in code, but unregistered by default.
// Enable temporarily via environment: SUN_API_ENABLED=true
const SUN_API_ENABLED = process.env.SUN_API_ENABLED === 'true';

const GOES_CACHE_MS = 90 * 1000;
const goesCache = { xray: new Map(), proton: new Map() };

// OVATION aurora cache — model updates every ~15 min
const OVATION_CACHE_MS = 10 * 60 * 1000;
let ovationCache = { data: null, t: 0 };

// SDO image cache — images update every ~15 min
const SDO_CACHE_MS = 15 * 60 * 1000;
const sdoImageCache = new Map();
const VALID_SDO_WAVELENGTHS = new Set(['0171', '0193', '0304', '1700', 'HMIBC', 'HMIIF']);

// NSO/GONG synoptic magnetogram (magmap.nso.edu — HTML lists latest JPG path)
const GONG_SYNOPTIC_CACHE_MS = 40 * 60 * 1000;
let gongSynopticCache = { buf: null, t: 0, sourceUrl: null };

// NOAA Kp forecast (3-day, 3h intervals)
const KP_FORECAST_CACHE_MS = 10 * 60 * 1000;
let kpForecastCache = { data: null, t: 0 };

// Stanford JSOC HMI helioseismic full-Sun composite (Carrington map; ~12 h refresh)
const FARSIDE_COMPOSITE_CACHE_MS = 45 * 60 * 1000;
let farsideCompositeCache = { buf: null, t: 0 };
const FARSIDE_AR_CACHE_MS = 45 * 60 * 1000;
let farsideArCache = { data: null, t: 0 };
const JSOC_FARSIDE_COMPOSITE =
  'http://jsoc.stanford.edu/data/farside/Recent/Composite_Map.png';
const JSOC_FARSIDE_AR_LIST =
  'http://jsoc.stanford.edu/data/farside/Recent/AR_List.txt';

function parseFarsideArList(text) {
  const regions = [];
  for (const line of String(text).split(/\r?\n/)) {
    const m = line.match(
      /^(FS-\d{4}-\d+)\s+([-\d.]+)\s+([-\d.]+)\s+(\d+)\s+(\S+)\s+([-\d.]+)/,
    );
    if (m) {
      regions.push({
        id: m[1],
        longitude: parseFloat(m[2]),
        latitude: parseFloat(m[3]),
        strength: parseInt(m[4], 10),
        etaEastLimb: m[5],
        daysToLimb: parseFloat(m[6]),
      });
    }
  }
  return regions;
}

async function resolveLatestGongSynopticUrl() {
  const { data: html } = await axios.get('https://magmap.nso.edu/', {
    responseType: 'text',
    timeout: 20000,
  });
  const m = html.match(/<IMG\s+SRC="(\/oQR\/zq1\/[^"]+\.jpg)"/i);
  if (!m) throw new Error('Could not parse GONG synoptic image path from magmap.nso.edu');
  return `https://magmap.nso.edu${m[1]}`;
}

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
        solarWindDensity: latestData.solarWindDensity,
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
    const hours = Math.min(Math.max(parseInt(req.query.hours) || 24, 1), 168);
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
    res.status(502).json({ error: 'Unable to load GOES X-ray data' });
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
    res.status(502).json({ error: 'Unable to load GOES proton data' });
  }
});

/**
 * Proxy: NOAA SWPC OVATION aurora model data (360×181 grid, ergs/cm²).
 * Updates every ~15 min. We cache for 10 min to avoid hammering NOAA.
 */
router.get('/aurora-ovation', async (req, res) => {
  try {
    if (ovationCache.data && Date.now() - ovationCache.t < OVATION_CACHE_MS) {
      return res.json(ovationCache.data);
    }
    const response = await axios.get(
      'https://services.swpc.noaa.gov/json/ovation_aurora_latest.json',
      { timeout: 12000 },
    );
    ovationCache = { data: response.data, t: Date.now() };
    res.json(response.data);
  } catch (err) {
    console.error('OVATION aurora proxy error:', err.message);
    // Return stale cache rather than a hard error if we have it
    if (ovationCache.data) return res.json(ovationCache.data);
    res.status(502).json({ error: 'OVATION data unavailable' });
  }
});

/**
 * Proxy: SDO latest solar images (avoids CORS). Streams JPEG back to client.
 * ?wavelength=0193 (default) — valid: 0171, 0193, 0304, 1700, HMIBC, HMIIF
 */
router.get('/sdo-latest', async (req, res) => {
  const wl = String(req.query.wavelength || '0193').toUpperCase();
  const wavelength = VALID_SDO_WAVELENGTHS.has(wl) ? wl : '0193';
  const now = Date.now();
  const cached = sdoImageCache.get(wavelength);

  if (cached && now - cached.t < SDO_CACHE_MS) {
    res.set('Content-Type', 'image/jpeg');
    res.set('Cache-Control', 'public, max-age=900');
    return res.send(cached.buf);
  }

  try {
    const url = `https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_${wavelength}.jpg`;
    const response = await axios.get(url, {
      responseType: 'arraybuffer',
      timeout: 15000,
      maxContentLength: MAX_IMAGE_BYTES,
    });
    const buf = Buffer.from(response.data);
    sdoImageCache.set(wavelength, { buf, t: now });
    res.set('Content-Type', 'image/jpeg');
    res.set('Cache-Control', 'public, max-age=900');
    res.send(buf);
  } catch (err) {
    console.error('SDO image proxy error:', err.message);
    if (cached) {
      res.set('Content-Type', 'image/jpeg');
      return res.send(cached.buf);
    }
    res.status(502).json({ error: 'SDO image unavailable' });
  }
});

/**
 * Proxy: NOAA SWPC solar active regions (sunspot groups with lat/lon).
 */
if (SUN_API_ENABLED) {
  // NOAA solar active regions cache
  const SOLAR_REGIONS_CACHE_MS = 10 * 60 * 1000;
  let solarRegionsCache = { data: null, t: 0 };

  // NASA DONKI CME (no API key for read-only WS in practice)
  const DONKI_CME_CACHE_MS = 25 * 60 * 1000;
  let donkiCmeCache = { data: null, t: 0 };

  const { carringtonL0Degrees, carringtonL0Radians } = require('../utils/solarL0');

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
    // Best-effort Earth shock arrival time: from enlilList first, then top-level field
    const enlilArrival =
      a?.enlilList?.find((e) => e.estimatedShockArrivalTime)?.estimatedShockArrivalTime || null;
    const estimatedShockArrivalTime = enlilArrival || a?.estimatedShockArrivalTime || null;

    // Approximate arrival from time21_5 + travel time if no explicit arrival given
    let approxArrivalTime = estimatedShockArrivalTime;
    if (!approxArrivalTime && a?.time21_5 && a?.speed > 0) {
      // Distance from 21.5 Rs to 1 AU ≈ 134.7 million km
      const remainingKm = 134_700_000;
      const travelMs = (remainingKm / a.speed) * 1000; // speed in km/s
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

  router.get('/solar-regions', async (req, res) => {
    try {
      if (solarRegionsCache.data && Date.now() - solarRegionsCache.t < SOLAR_REGIONS_CACHE_MS) {
        return res.json(solarRegionsCache.data);
      }
      const response = await axios.get('https://services.swpc.noaa.gov/json/solar_regions.json', {
        timeout: 12000,
      });
      solarRegionsCache = { data: response.data, t: Date.now() };
      res.json(response.data);
    } catch (err) {
      console.error('Solar regions proxy error:', err.message);
      if (solarRegionsCache.data) return res.json(solarRegionsCache.data);
      res.status(502).json({ error: 'Solar regions data unavailable' });
    }
  });

  /**
   * Carrington L0 (disk-center longitude) for Earth/far-side terminator on synoptic maps.
   */
  router.get('/solar-l0', (req, res) => {
    const d = new Date();
    res.json({
      degrees: carringtonL0Degrees(d),
      radians: carringtonL0Radians(d),
      timestamp: d.toISOString(),
    });
  });

  /**
   * Recent CMEs from NASA DONKI (latitude/longitude when available).
   */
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
      donkiCmeCache = { data: payload, t: Date.now() };
      res.json(payload);
    } catch (err) {
      console.error('DONKI CME proxy error:', err.message);
      if (donkiCmeCache.data) return res.json(donkiCmeCache.data);
      res.status(502).json({ error: 'DONKI CME data unavailable' });
    }
  });
}

/**
 * Latest NSO/GONG zero-point corrected synoptic magnetogram (full-sphere Carrington map, JPEG).
 * Scrapes https://magmap.nso.edu/ for the current image path, then proxies the file.
 */
/**
 * Remove baked-in coordinate grid/labels from the GONG magnetogram.
 *
 * The GONG synoptic JPEG has thin grid lines (~1px) and text labels overlaid
 * on the actual magnetogram data. A median filter is ideal for removing thin
 * lines because it preserves edges of real features (sunspots/faculae) while
 * replacing isolated pixel spikes (grid lines, text strokes) with the median
 * of their neighbours.
 *
 * Pipeline:
 *  1. Crop the outer border (which has date/scale annotations)
 *  2. Convert to greyscale (we only need magnetic field intensity)
 *  3. Apply median filter (size 5) — kills 1-3px lines and text
 *  4. Apply a very gentle blur (sigma 0.8) to smooth any remaining jaggies
 *  5. Scale back to original dimensions and export as JPEG
 */
async function cleanGongMagnetogram(rawBuf) {
  const meta = await sharp(rawBuf).metadata();
  const { width, height } = meta;

  // Border pixel estimates for the 420×240 GONG image.
  // Top: date/CR labels (~8%), Bottom: longitude scale (~13%), Sides: lat labels (~6%)
  const cropTop    = Math.round(height * 0.09);
  const cropBottom = Math.round(height * 0.14);
  const cropLeft   = Math.round(width  * 0.06);
  const cropRight  = Math.round(width  * 0.06);

  const dataW = width  - cropLeft - cropRight;
  const dataH = height - cropTop  - cropBottom;

  const cleaned = await sharp(rawBuf)
    .extract({ left: cropLeft, top: cropTop, width: dataW, height: dataH })
    .greyscale()
    .median(5)          // removes thin lines/text (odd integer, ≥3)
    .blur(0.8)          // smooth residual artifacts
    .resize(width, height, { fit: 'fill', kernel: 'lanczos3' }) // restore full size
    .jpeg({ quality: 92 })
    .toBuffer();

  return cleaned;
}

router.get('/gong-synoptic', async (req, res) => {
  const now = Date.now();
  if (gongSynopticCache.buf && now - gongSynopticCache.t < GONG_SYNOPTIC_CACHE_MS) {
    res.set('Content-Type', 'image/jpeg');
    res.set('Cache-Control', 'public, max-age=2400');
    res.set('X-GONG-Source-URL', gongSynopticCache.sourceUrl || '');
    return res.send(gongSynopticCache.buf);
  }
  try {
    const url = await resolveLatestGongSynopticUrl();
    const response = await axios.get(url, { responseType: 'arraybuffer', timeout: 25000, maxContentLength: MAX_IMAGE_BYTES });
    const rawBuf = Buffer.from(response.data);
    const buf = await cleanGongMagnetogram(rawBuf);
    gongSynopticCache = { buf, t: now, sourceUrl: url };
    res.set('Content-Type', 'image/jpeg');
    res.set('Cache-Control', 'public, max-age=2400');
    res.set('X-GONG-Source-URL', url);
    res.send(buf);
  } catch (err) {
    console.error('GONG synoptic proxy error:', err.message);
    if (gongSynopticCache.buf) {
      res.set('Content-Type', 'image/jpeg');
      res.set('X-GONG-Source-URL', gongSynopticCache.sourceUrl || '');
      return res.send(gongSynopticCache.buf);
    }
    res.status(502).json({ error: 'GONG synoptic map unavailable' });
  }
});

/**
 * NOAA 3-day Kp forecast (3-hour intervals).
 * Returns observed entries plus future forecasted entries, with a
 * computed stormForecast summarising the next incoming peak.
 */
router.get('/kp-forecast', async (req, res) => {
  try {
    if (kpForecastCache.data && Date.now() - kpForecastCache.t < KP_FORECAST_CACHE_MS) {
      return res.json(kpForecastCache.data);
    }
    const response = await axios.get(
      'https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json',
      { timeout: 12000 },
    );
    const raw = Array.isArray(response.data) ? response.data : [];
    const now = new Date();

    // Separate observed vs forecast
    const forecast = raw.map((e) => ({
      time: e.time_tag,
      kp: Number(e.kp),
      observed: e.observed === 'observed',
    }));

    // Find the next storm peak in upcoming forecast entries (kp >= 4)
    const upcoming = forecast.filter((e) => !e.observed && new Date(e.time) > now && e.kp >= 4);
    let stormForecast = null;
    if (upcoming.length > 0) {
      // Find peak kp within upcoming forecast
      const peak = upcoming.reduce((best, e) => (e.kp > best.kp ? e : best), upcoming[0]);
      // Estimate expected solar wind dynamic pressure from peak Kp empirically:
      // P_dyn ~ 2.0 * exp(0.33 * Kp) nPa  (quiet Kp=0 → ~2 nPa, storm Kp=9 → ~30 nPa)
      const P_dyn = 2.0 * Math.exp(0.33 * peak.kp);
      const R_mp = 11.4 * Math.pow(P_dyn, -1 / 6.6);

      stormForecast = {
        peakKp: peak.kp,
        peakTime: peak.time,
        msUntilPeak: new Date(peak.time).getTime() - now.getTime(),
        expectedR_mp: Math.round(R_mp * 10) / 10,
        severity: peak.kp >= 8 ? 'Extreme' : peak.kp >= 6 ? 'Severe' : peak.kp >= 5 ? 'Moderate' : 'Minor',
      };
    }

    const payload = { forecast, stormForecast, source: 'NOAA SWPC', fetchedAt: now.toISOString() };
    kpForecastCache = { data: payload, t: Date.now() };
    res.json(payload);
  } catch (err) {
    console.error('Kp forecast proxy error:', err.message);
    if (kpForecastCache.data) return res.json(kpForecastCache.data);
    res.status(502).json({ error: 'Kp forecast unavailable' });
  }
});

/**
 * Proxy: JSOC Stanford HMI full-Sun composite (helioseismic far hemisphere + front magnetogram).
 * Carrington-style unwrap — use on the sphere with heliographic UVs, not as an SDO disk.
 */
router.get('/farside-composite', async (req, res) => {
  const now = Date.now();
  if (farsideCompositeCache.buf && now - farsideCompositeCache.t < FARSIDE_COMPOSITE_CACHE_MS) {
    res.set('Content-Type', 'image/png');
    res.set('Cache-Control', 'public, max-age=1800');
    return res.send(farsideCompositeCache.buf);
  }
  try {
    const response = await axios.get(JSOC_FARSIDE_COMPOSITE, {
      responseType: 'arraybuffer',
      timeout: 20000,
      maxContentLength: MAX_IMAGE_BYTES,
    });
    const buf = Buffer.from(response.data);
    farsideCompositeCache = { buf, t: now };
    res.set('Content-Type', 'image/png');
    res.set('Cache-Control', 'public, max-age=1800');
    res.send(buf);
  } catch (err) {
    console.error('Farside composite proxy error:', err.message);
    if (farsideCompositeCache.buf) {
      res.set('Content-Type', 'image/png');
      return res.send(farsideCompositeCache.buf);
    }
    res.status(502).json({ error: 'Farside composite unavailable' });
  }
});

/**
 * Proxy: JSOC far-side strong active region candidates (parsed from AR_List.txt).
 */
router.get('/farside-regions', async (req, res) => {
  try {
    if (farsideArCache.data && Date.now() - farsideArCache.t < FARSIDE_AR_CACHE_MS) {
      return res.json({ regions: farsideArCache.data, source: 'Stanford JSOC / HMI' });
    }
    const response = await axios.get(JSOC_FARSIDE_AR_LIST, {
      responseType: 'text',
      timeout: 15000,
    });
    const regions = parseFarsideArList(response.data);
    farsideArCache = { data: regions, t: Date.now() };
    res.json({ regions, source: 'Stanford JSOC / HMI' });
  } catch (err) {
    console.error('Farside regions proxy error:', err.message);
    if (farsideArCache.data) {
      return res.json({ regions: farsideArCache.data, source: 'Stanford JSOC / HMI (stale)' });
    }
    res.status(502).json({ error: 'Farside regions unavailable' });
  }
});

router.post('/sync', async (req, res) => {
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
});

module.exports = router;

