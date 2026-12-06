const SWPC_IMG_BASE = 'https://services.swpc.noaa.gov/images/animations';

export const COLOR = {
  primary: '#5ea500',
  yellow: '#efb100',
  orange: '#ff6900',
  red: '#fb2c36',
  sky: '#00a6f4',
  blue: '#2b7fff',
  purple: '#ad46ff',
};

/** Flat thumbnail grid sections (Sun / CME / Aurora) — no tabs */
export function buildLiveImageSections(apiBase) {
  const sunSwpc = [
    { wl: '094', label: 'SUVI 94 Å' },
    { wl: '131', label: 'SUVI 131 Å' },
    { wl: '171', label: 'SUVI 171 Å' },
    { wl: '195', label: 'SUVI 195 Å' },
    { wl: '284', label: 'SUVI 284 Å' },
    { wl: '304', label: 'SUVI 304 Å' },
  ].map(({ wl, label }) => ({
    label,
    src: `${SWPC_IMG_BASE}/suvi/primary/${wl}/latest.png`,
  }));

  sunSwpc.push({
    label: 'SUVI — six-channel map',
    src: `${SWPC_IMG_BASE}/suvi/primary/map/latest.png`,
  });
  sunSwpc.push({
    label: 'SDO HMI intensitygram (SWPC 512)',
    src: `${SWPC_IMG_BASE}/sdo-hmii/latest.jpg`,
  });

  const sunSdo = [
    { code: '0171', label: 'SDO / AIA 171 Å' },
    { code: '0193', label: 'SDO / AIA 193 Å' },
    { code: '0304', label: 'SDO / AIA 304 Å' },
    { code: '1700', label: 'SDO / AIA 1700 Å' },
    { code: 'HMIBC', label: 'SDO / HMI line-of-sight magnetogram' },
    { code: 'HMIIF', label: 'SDO / HMI continuum' },
  ].map(({ code, label }) => ({
    label,
    src: `${apiBase}/dashboard/sdo-latest?wavelength=${code}`,
  }));

  const sunProxy = [
    {
      label: 'GONG synoptic magnetogram (full Sun)',
      src: `${apiBase}/dashboard/gong-synoptic`,
    },
    {
      label: 'HMI far-side + front composite (JSOC)',
      src: `${apiBase}/dashboard/farside-composite`,
    },
  ];

  const cme = [
    { label: 'LASCO C2 (SOHO)', src: `${SWPC_IMG_BASE}/lasco-c2/latest.jpg` },
    { label: 'LASCO C3 (SOHO)', src: `${SWPC_IMG_BASE}/lasco-c3/latest.jpg` },
    { label: 'CCOR-1 coronagraph (GOES)', src: `${SWPC_IMG_BASE}/ccor1/latest.jpg` },
    { label: 'CCOR-1 difference (transients)', src: `${SWPC_IMG_BASE}/ccor1-diff/latest.jpg` },
  ];

  const aurora = [
    { label: 'WSA-Enlil solar wind forecast', src: `${SWPC_IMG_BASE}/enlil/latest.jpg` },
    { label: 'OVATION — northern hemisphere', src: `${SWPC_IMG_BASE}/ovation/north/latest.jpg` },
    { label: 'OVATION — southern hemisphere', src: `${SWPC_IMG_BASE}/ovation/south/latest.jpg` },
  ];

  return [
    {
      id: 'sun',
      title: 'Sun',
      blurb: 'SUVI, SDO/AIA & HMI, GONG Carrington map, and JSOC far-side composite.',
      items: [...sunSwpc, ...sunSdo, ...sunProxy],
    },
    {
      id: 'cme',
      title: 'CME',
      blurb: 'White-light coronagraphs on SWPC (LASCO, CCOR-1).',
      items: cme,
    },
    {
      id: 'aurora',
      title: 'Aurora & forecasts',
      blurb: 'WSA-Enlil inner-heliosphere model and OVATION auroral oval.',
      items: aurora,
    },
  ];
}

export const CHART_EXPLANATIONS = {
  solarWind:
    'The solar wind is a stream of charged particles from the Sun. High speeds (above ~500 km/s) can compress Earth’s magnetosphere and increase geomagnetic activity, potentially affecting satellites and power grids.',
  kIndex:
    'The Kp index measures geomagnetic disturbance on a 0–9 scale. Values of 5 or higher indicate a geomagnetic storm; values of 7+ can produce aurora visible at mid-latitudes.',
  protonFlux:
    'Energetic protons from solar events can penetrate spacecraft shielding. Elevated levels pose radiation risks to astronauts and can disrupt satellite electronics and polar radio communications.',
  xrayFlux:
    'Solar X-ray flux indicates flare activity. Flares are classified as A, B, C, M, or X based on peak flux, with X-class flares being the most powerful and capable of causing radio blackouts.',
};