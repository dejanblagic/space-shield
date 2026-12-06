const axios = require('axios');
const {
  toFiniteNumber,
  NOAA_API_BASE,
  GOES_SECONDARY,
  XRAY_BAND,
  PROTON_BAND,
} = require('./noaaCore');

async function fetchGoesSecondaryJson(endpoint) {
  const response = await axios.get(`${NOAA_API_BASE}${endpoint}`, { timeout: 45000 });
  return response.data;
}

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
  fetchGoesXraySeries,
  fetchGoesProtonSeries,
  XRAY_BAND,
  PROTON_BAND,
};