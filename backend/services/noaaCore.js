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

module.exports = {
  NOAA_API_BASE,
  GOES_SECONDARY,
  XRAY_BAND,
  PROTON_BAND,
  toFiniteNumber,
  clampKp,
  fetchFromEndpoints,
};