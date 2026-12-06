const axios = require('axios');
const sharp = require('sharp');
const { GOES_CACHE_MS, VALID_GOES_WINDOWS } = require('./cacheState');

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

function parseWindow(query) {
  const w = String(query || '6h').toLowerCase();
  return VALID_GOES_WINDOWS.has(w) ? w : '6h';
}

async function cleanGongMagnetogram(rawBuf) {
  const meta = await sharp(rawBuf).metadata();
  const { width, height } = meta;

  const cropTop = Math.round(height * 0.09);
  const cropBottom = Math.round(height * 0.14);
  const cropLeft = Math.round(width * 0.06);
  const cropRight = Math.round(width * 0.06);

  const dataW = width - cropLeft - cropRight;
  const dataH = height - cropTop - cropBottom;

  return sharp(rawBuf)
    .extract({ left: cropLeft, top: cropTop, width: dataW, height: dataH })
    .greyscale()
    .median(5)
    .blur(0.8)
    .resize(width, height, { fit: 'fill', kernel: 'lanczos3' })
    .jpeg({ quality: 92 })
    .toBuffer();
}

module.exports = {
  parseFarsideArList,
  resolveLatestGongSynopticUrl,
  cacheGet,
  parseWindow,
  cleanGongMagnetogram,
};