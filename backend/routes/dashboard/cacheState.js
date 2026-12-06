const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

const GOES_CACHE_MS = 90 * 1000;
const goesCache = { xray: new Map(), proton: new Map() };

const OVATION_CACHE_MS = 10 * 60 * 1000;
const ovationCache = { data: null, t: 0 };

const SDO_CACHE_MS = 15 * 60 * 1000;
const sdoImageCache = new Map();
const VALID_SDO_WAVELENGTHS = new Set(['0171', '0193', '0304', '1700', 'HMIBC', 'HMIIF']);

const GONG_SYNOPTIC_CACHE_MS = 40 * 60 * 1000;
const gongSynopticCache = { buf: null, t: 0, sourceUrl: null };

const KP_FORECAST_CACHE_MS = 10 * 60 * 1000;
const kpForecastCache = { data: null, t: 0 };

const FARSIDE_COMPOSITE_CACHE_MS = 45 * 60 * 1000;
const farsideCompositeCache = { buf: null, t: 0 };
const FARSIDE_AR_CACHE_MS = 45 * 60 * 1000;
const farsideArCache = { data: null, t: 0 };

const JSOC_FARSIDE_COMPOSITE =
  'http://jsoc.stanford.edu/data/farside/Recent/Composite_Map.png';
const JSOC_FARSIDE_AR_LIST =
  'http://jsoc.stanford.edu/data/farside/Recent/AR_List.txt';

const VALID_GOES_WINDOWS = new Set(['6h', '1d', '3d', '7d']);

module.exports = {
  MAX_IMAGE_BYTES,
  GOES_CACHE_MS,
  goesCache,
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
  VALID_GOES_WINDOWS,
};