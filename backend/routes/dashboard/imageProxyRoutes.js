const express = require('express');
const axios = require('axios');
const {
  MAX_IMAGE_BYTES,
  OVATION_CACHE_MS,
  ovationCache,
  SDO_CACHE_MS,
  sdoImageCache,
  VALID_SDO_WAVELENGTHS,
  GONG_SYNOPTIC_CACHE_MS,
  gongSynopticCache,
  KP_FORECAST_CACHE_MS,
  kpForecastCache,
  FARSIDE_COMPOSITE_CACHE_MS,
  farsideCompositeCache,
  FARSIDE_AR_CACHE_MS,
  farsideArCache,
  JSOC_FARSIDE_COMPOSITE,
  JSOC_FARSIDE_AR_LIST,
} = require('./cacheState');
const {
  parseFarsideArList,
  resolveLatestGongSynopticUrl,
  cleanGongMagnetogram,
} = require('./helpers');

const router = express.Router();

router.get('/aurora-ovation', async (req, res) => {
  try {
    if (ovationCache.data && Date.now() - ovationCache.t < OVATION_CACHE_MS) {
      return res.json(ovationCache.data);
    }
    const response = await axios.get(
      'https://services.swpc.noaa.gov/json/ovation_aurora_latest.json',
      { timeout: 12000 },
    );
    ovationCache.data = response.data;
    ovationCache.t = Date.now();
    res.json(response.data);
  } catch (err) {
    console.error('OVATION aurora proxy error:', err.message);
    if (ovationCache.data) return res.json(ovationCache.data);
    res.status(502).json({ error: 'OVATION data unavailable' });
  }
});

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
    const response = await axios.get(url, {
      responseType: 'arraybuffer',
      timeout: 25000,
      maxContentLength: MAX_IMAGE_BYTES,
    });
    const rawBuf = Buffer.from(response.data);
    const buf = await cleanGongMagnetogram(rawBuf);
    gongSynopticCache.buf = buf;
    gongSynopticCache.t = now;
    gongSynopticCache.sourceUrl = url;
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

    const forecast = raw.map((e) => ({
      time: e.time_tag,
      kp: Number(e.kp),
      observed: e.observed === 'observed',
    }));

    const upcoming = forecast.filter((e) => !e.observed && new Date(e.time) > now && e.kp >= 4);
    let stormForecast = null;
    if (upcoming.length > 0) {
      const peak = upcoming.reduce((best, e) => (e.kp > best.kp ? e : best), upcoming[0]);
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
    kpForecastCache.data = payload;
    kpForecastCache.t = Date.now();
    res.json(payload);
  } catch (err) {
    console.error('Kp forecast proxy error:', err.message);
    if (kpForecastCache.data) return res.json(kpForecastCache.data);
    res.status(502).json({ error: 'Kp forecast unavailable' });
  }
});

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
    farsideCompositeCache.buf = buf;
    farsideCompositeCache.t = now;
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
    farsideArCache.data = regions;
    farsideArCache.t = Date.now();
    res.json({ regions, source: 'Stanford JSOC / HMI' });
  } catch (err) {
    console.error('Farside regions proxy error:', err.message);
    if (farsideArCache.data) {
      return res.json({ regions: farsideArCache.data, source: 'Stanford JSOC / HMI (stale)' });
    }
    res.status(502).json({ error: 'Farside regions unavailable' });
  }
});

module.exports = router;