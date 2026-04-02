const axios = require('axios');

const NOAA_API_BASE = process.env.NOAA_API_BASE || 'https://services.swpc.noaa.gov';

const GOES_SECONDARY = {
  '6h': {
    xray: '/json/goes/secondary/xrays-6-hour.json',
    proton: '/json/goes/secondary/integral-protons-6-hour.json',
  },
  '1d': {
    xray: '/json/goes/secondary/xrays-1-day.json',
    proton: '/json/goes/secondary/integral-protons-1-day.json',
  },
  '3d': {
    xray: '/json/goes/secondary/xrays-3-day.json',
    proton: '/json/goes/secondary/integral-protons-3-day.json',
  },
  '7d': {
    xray: '/json/goes/secondary/xrays-7-day.json',
    proton: '/json/goes/secondary/integral-protons-7-day.json',
  },
};

const XRAY_BAND = '0.1-0.8nm';
const PROTON_BAND = '>=10 MeV';

function toFiniteNumber(value, fallback = 0) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : fallback;
  }
  if (typeof value === 'string') {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

function clampKp(value) {
  const n = toFiniteNumber(value, 0);
  if (!Number.isFinite(n)) return 0;
  return Math.min(9, Math.max(0, n));
}

async function fetchFromEndpoints(endpoints) {
  let lastError = null;
  for (const endpoint of endpoints) {
    try {
      const response = await axios.get(`${NOAA_API_BASE}${endpoint}`, { timeout: 30000 });
      return response.data;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error('All NOAA endpoints failed');
}

function findLatestNumericValue(data, keys, fallback = null) {
  if (!Array.isArray(data) || data.length === 0) return fallback;

  for (let i = data.length - 1; i >= 0; i -= 1) {
    const row = data[i];
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue;

    for (const key of keys) {
      const numeric = toFiniteNumber(row[key], NaN);
      if (Number.isFinite(numeric) && numeric > 0) {
        return numeric;
      }
    }
  }

  return fallback;
}

function rowWindSpeed(row) {
  const keys = ['proton_speed', 'speed', 'plasma_speed'];
  for (const key of keys) {
    const v = toFiniteNumber(row[key], NaN);
    if (Number.isFinite(v) && v > 0) return v;
  }
  return NaN;
}

/**
 * Prefer the latest time_tag cluster; within it, prefer active === true with valid speed (e.g. DSCOVR vs ACE).
 */
function pickLatestWindFromRtsw(data) {
  if (!Array.isArray(data) || data.length === 0) return null;

  let latestMs = -Infinity;
  let lastTag = '';
  for (const r of data) {
    if (!r || !r.time_tag) continue;
    const ms = new Date(r.time_tag).getTime();
    if (Number.isFinite(ms) && ms >= latestMs) {
      latestMs = ms;
      lastTag = r.time_tag;
    }
  }
  if (!lastTag) lastTag = data[data.length - 1].time_tag;

  const cluster = data.filter((r) => r && r.time_tag === lastTag);
  const rows = cluster.length > 0 ? cluster : [data[data.length - 1]];

  const withSpeed = rows.filter((r) => Number.isFinite(rowWindSpeed(r)));
  const preferred =
    withSpeed.find((r) => r.active === true) ||
    withSpeed[withSpeed.length - 1] ||
    rows[rows.length - 1];

  let speed = rowWindSpeed(preferred);
  if (!Number.isFinite(speed) || speed <= 0) {
    speed = findLatestNumericValue(data, ['proton_speed', 'speed', 'plasma_speed'], NaN);
  }
  if (!Number.isFinite(speed) || speed <= 0) return null;

  const row = Number.isFinite(rowWindSpeed(preferred)) && rowWindSpeed(preferred) > 0 ? preferred : data[data.length - 1];

  return {
    speed,
    density: toFiniteNumber(row.proton_density ?? row.density, 0),
    temperature: toFiniteNumber(row.proton_temperature ?? row.temperature, 0),
    timestamp: new Date(row.time_tag || preferred.time_tag || Date.now()),
  };
}

/**
 * Fetch real-time solar wind data
 */
async function fetchSolarWindData() {
  try {
    const data = await fetchFromEndpoints([
      '/json/rtsw/rtsw_wind_1m.json',
      '/json/rtsw/rtsw_wind_5m.json',
      '/json/rtsw/rtsw_wind.json',
    ]);

    if (Array.isArray(data) && data.length > 0) {
      const picked = pickLatestWindFromRtsw(data);
      if (picked) return picked;
    }
    return null;
  } catch (error) {
    console.error('Error fetching solar wind data:', error.message);
    return null;
  }
}

/**
 * Fetch K-index data (geomagnetic activity)
 */
async function fetchKIndexData() {
  try {
    const response = await axios.get(`${NOAA_API_BASE}/json/planetary_k_index_1m.json`, { timeout: 30000 });
    const data = response.data;

    if (data && data.length > 0) {
      const latest = data[data.length - 1];
      const estimatedKp = toFiniteNumber(latest.estimated_kp, NaN);
      const kpIndex = toFiniteNumber(latest.kp_index, NaN);
      const kpText = toFiniteNumber(latest.kp, NaN);

      let kIndexValue = Number.isFinite(estimatedKp)
        ? estimatedKp
        : (Number.isFinite(kpIndex) ? kpIndex : toFiniteNumber(kpText, 0));

      kIndexValue = clampKp(kIndexValue);

      return {
        kIndex: kIndexValue,
        timestamp: new Date(latest.time_tag),
      };
    }
    return null;
  } catch (error) {
    console.error('Error fetching K-index data:', error.message);
    return null;
  }
}

/**
 * Fetch solar flare data
 */
async function fetchSolarFlares() {
  try {
    const data = await fetchFromEndpoints([
      '/json/goes/primary/xray-flares-7-day.json',
      '/json/goes/primary/xray-flares-latest.json',
    ]);

    const flares = [];
    const list = Array.isArray(data) ? data : [];
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    list.forEach((flare) => {
      const begin = flare.begin_time || flare.time_tag;
      const flareTime = new Date(flare.max_time || begin);
      if (Number.isNaN(flareTime.getTime())) return;
      if (flareTime <= oneDayAgo) return;

      const cls = flare.class_type || flare.max_class || flare.begin_class || 'C';
      const ar = flare.active_region_num != null && flare.active_region_num !== ''
        ? String(flare.active_region_num)
        : 'Unknown';

      flares.push({
        class: cls,
        peakTime: flareTime,
        activeRegion: ar,
        beginTime: flare.begin_time,
        endTime: flare.end_time,
      });
    });
    return flares;
  } catch (error) {
    console.error('Error fetching solar flare data:', error.message);
    return [];
  }
}

/**
 * Calculate atmospheric drag based on solar activity
 */
function calculateAtmosphericDrag(solarWindSpeed, kIndex) {
  const safeSolarWindSpeed = toFiniteNumber(solarWindSpeed, 400);
  const safeKIndex = clampKp(toFiniteNumber(kIndex, 3));

  const baseDrag = 1.0;
  const windContribution = Math.min(1, Math.max(0, (safeSolarWindSpeed - 300) / 500));
  const kContribution = safeKIndex / 9;
  const dragFactor = baseDrag + (windContribution * 0.8) + (kContribution * 1.2);
  const result = Math.round(dragFactor * 100) / 100;
  return Number.isFinite(result) ? result : 1.0;
}

function normalizeWindSpeed(solarWind) {
  if (!solarWind) return 400;
  const raw = toFiniteNumber(solarWind.speed, NaN);
  if (Number.isFinite(raw) && raw > 0) return raw;
  return 400;
}

function normalizeKIndex(kIndex) {
  const k = clampKp(toFiniteNumber(kIndex?.kIndex, 3));
  return Number.isFinite(k) ? k : 3;
}

/**
 * Fetch all space weather data and combine into single object
 */
async function fetchAllSpaceWeatherData() {
  try {
    const [solarWind, kIndex, flares] = await Promise.all([
      fetchSolarWindData(),
      fetchKIndexData(),
      fetchSolarFlares(),
    ]);

    const windSpeed = normalizeWindSpeed(solarWind);
    const kIdx = normalizeKIndex(kIndex);
    const atmosphericDrag = calculateAtmosphericDrag(windSpeed, kIdx);

    return {
      solarWindSpeed: windSpeed,
      solarWindDensity: solarWind?.density || 5,
      kIndex: kIdx,
      kpIndex: kIdx,
      solarFlares: flares,
      atmosphericDrag,
      timestamp: new Date(),
    };
  } catch (error) {
    console.error('Error fetching space weather data:', error.message);
    return {
      solarWindSpeed: 400,
      kIndex: 3,
      kpIndex: 3,
      solarFlares: [],
      atmosphericDrag: 1.0,
      timestamp: new Date(),
    };
  }
}

async function fetchGoesSecondaryJson(endpoint) {
  const response = await axios.get(`${NOAA_API_BASE}${endpoint}`, { timeout: 45000 });
  return response.data;
}

/**
 * GOES X-ray flux time series (one band) for charts.
 * @param {string} windowKey - '6h' | '1d' | '3d' | '7d'
 */
async function fetchGoesXraySeries(windowKey = '6h') {
  const paths = GOES_SECONDARY[windowKey] || GOES_SECONDARY['6h'];
  const raw = await fetchGoesSecondaryJson(paths.xray);
  if (!Array.isArray(raw)) return [];

  const points = [];
  for (const row of raw) {
    if (!row || row.energy !== XRAY_BAND) continue;
    const t = new Date(row.time_tag).getTime();
    const flux = toFiniteNumber(row.flux, NaN);
    if (!Number.isFinite(t) || !Number.isFinite(flux) || flux <= 0) continue;
    points.push({ t, time: row.time_tag, flux });
  }
  points.sort((a, b) => a.t - b.t);
  return points;
}

/**
 * GOES integral proton flux (>=10 MeV) for charts.
 * @param {string} windowKey - '6h' | '1d' | '3d' | '7d'
 */
async function fetchGoesProtonSeries(windowKey = '6h') {
  const paths = GOES_SECONDARY[windowKey] || GOES_SECONDARY['6h'];
  const raw = await fetchGoesSecondaryJson(paths.proton);
  if (!Array.isArray(raw)) return [];

  const points = [];
  for (const row of raw) {
    if (!row || row.energy !== PROTON_BAND) continue;
    const t = new Date(row.time_tag).getTime();
    const flux = toFiniteNumber(row.flux, NaN);
    if (!Number.isFinite(t) || !Number.isFinite(flux) || flux <= 0) continue;
    points.push({ t, time: row.time_tag, flux });
  }
  points.sort((a, b) => a.t - b.t);
  return points;
}

module.exports = {
  fetchSolarWindData,
  fetchKIndexData,
  fetchSolarFlares,
  calculateAtmosphericDrag,
  fetchAllSpaceWeatherData,
  fetchGoesXraySeries,
  fetchGoesProtonSeries,
  GOES_SECONDARY,
  XRAY_BAND,
  PROTON_BAND,
};
