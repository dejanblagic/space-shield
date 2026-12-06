const SWPC_IMG_BASE = 'https://services.swpc.noaa.gov/images/animations';

export const SUN_DEFAULT_TAB = 5;

export const COLOR = {
  primary: '#5ea500',
  yellow: '#efb100',
  orange: '#ff6900',
  red: '#fb2c36',
  sky: '#00a6f4',
  blue: '#2b7fff',
  purple: '#ad46ff',
};

export function buildImageSections(apiBase) {
  return [
    {
      id: 'sun',
      title: 'Sun',
      defaultTab: SUN_DEFAULT_TAB,
      items: [
        { label: 'SUVI 94 Å', src: `${SWPC_IMG_BASE}/suvi/primary/094/latest.png`, explanation: 'Captures extremely hot flare plasma at ~6 million K. Bright points reveal newly formed hot loops above active regions — an early indicator of solar flare activity.' },
        { label: 'SUVI 131 Å', src: `${SWPC_IMG_BASE}/suvi/primary/131/latest.png`, explanation: 'Sensitive to both hot flaring plasma (~10 million K) and cooler coronal loops (~400,000 K). One of the best channels for catching flares in progress.' },
        { label: 'SUVI 171 Å', src: `${SWPC_IMG_BASE}/suvi/primary/171/latest.png`, explanation: 'Shows the quiet corona at ~600,000 K. Dark patches are coronal holes — regions of open magnetic field where fast solar wind streams escape into space.' },
        { label: 'SUVI 195 Å', src: `${SWPC_IMG_BASE}/suvi/primary/195/latest.png`, explanation: 'One of the most commonly used channels, showing coronal plasma at ~1.5 million K. Active regions appear as bright clusters; coronal holes appear dark.' },
        { label: 'SUVI 284 Å', src: `${SWPC_IMG_BASE}/suvi/primary/284/latest.png`, explanation: 'Reveals hot coronal plasma at ~2 million K. Useful for tracking large-scale magnetic loop structures and monitoring active region evolution.' },
        { label: 'SUVI 304 Å', src: `${SWPC_IMG_BASE}/suvi/primary/304/latest.png`, explanation: 'Shows the chromosphere and transition region at ~50,000 K. Prominences and filaments glow brightly here — their eruption often triggers a CME.' },
        { label: 'SUVI Map', src: `${SWPC_IMG_BASE}/suvi/primary/map/latest.png`, explanation: 'Six-channel composite combining all SUVI wavelengths into one overview image. Useful for a quick full-picture assessment of solar activity across atmospheric layers.' },
        { label: 'HMI (SWPC)', src: `${SWPC_IMG_BASE}/sdo-hmii/latest.jpg`, explanation: 'SDO/HMI continuum image showing the photosphere. Sunspots appear as dark spots; large groups indicate active regions with higher flare potential.' },
        { label: 'AIA 171 Å', src: `${apiBase}/dashboard/sdo-latest?wavelength=0171`, explanation: 'SDO/AIA view of the quiet corona and upper transition region at ~600,000 K. Higher resolution than SUVI; ideal for tracing coronal loops and coronal holes.' },
        { label: 'AIA 193 Å', src: `${apiBase}/dashboard/sdo-latest?wavelength=0193`, explanation: 'Shows coronal plasma at ~1.2 million K plus very hot flare plasma at ~20 million K. Coronal holes appear as dark regions that pour fast solar wind toward Earth.' },
        { label: 'AIA 304 Å', src: `${apiBase}/dashboard/sdo-latest?wavelength=0304`, explanation: 'Chromospheric emission at ~50,000 K from SDO/AIA. Brighter and sharper than SUVI 304; best channel for watching filament eruptions and prominences lift off.' },
        { label: 'AIA 1700 Å', src: `${apiBase}/dashboard/sdo-latest?wavelength=1700`, explanation: 'Upper photosphere and chromosphere at ~5,000 K. Sunspot umbrae appear dark; bright plage regions around active areas indicate strong magnetic concentrations.' },
        { label: 'HMI Mag', src: `${apiBase}/dashboard/sdo-latest?wavelength=HMIBC`, explanation: 'Line-of-sight magnetic field map from SDO/HMI. White and black areas show opposite magnetic polarities. Tightly packed opposite-polarity regions are where flares and CMEs originate.' },
        { label: 'HMI Cont', src: `${apiBase}/dashboard/sdo-latest?wavelength=HMIIF`, explanation: 'High-resolution photospheric continuum from SDO/HMI. The clearest view of sunspot groups; large complex spot groups (delta-class) carry the highest flare risk.' },
        { label: 'GONG', src: `${apiBase}/dashboard/gong-synoptic`, explanation: 'Full-disk synoptic magnetogram from the Global Oscillation Network Group. Shows the global distribution of surface magnetic fields, including regions near the limb not visible in disk-center images.' },
        { label: 'Far-side', src: `${apiBase}/dashboard/farside-composite`, explanation: 'Helioseismic map of the far side of the Sun from JSOC/Stanford. Active regions modulate sound waves travelling through the Sun, letting us detect large sunspot groups up to two weeks before they rotate into Earth’s view.' },
      ],
    },
    {
      id: 'cme',
      title: 'CME',
      defaultTab: 0,
      items: [
        { label: 'LASCO C2', src: `${SWPC_IMG_BASE}/lasco-c2/latest.jpg`, explanation: 'SOHO/LASCO C2 coronagraph covering 1.5–6 solar radii. Best for detecting CMEs close to the Sun and measuring their initial speed and direction shortly after eruption.' },
        { label: 'LASCO C3', src: `${SWPC_IMG_BASE}/lasco-c3/latest.jpg`, explanation: 'SOHO/LASCO C3 coronagraph covering 3.7–30 solar radii. Shows CMEs expanding far into interplanetary space; a CME filling this field of view is large and likely Earth-directed.' },
        { label: 'CCOR-1', src: `${SWPC_IMG_BASE}/ccor1/latest.jpg`, explanation: 'GOES-18 Compact Coronagraph providing real-time CME monitoring from geostationary orbit — a complement to SOHO for redundancy and slightly different vantage point.' },
        { label: 'CCOR-1 Diff', src: `${SWPC_IMG_BASE}/ccor1-diff/latest.jpg`, explanation: 'Running-difference image that subtracts the previous frame from the current one. Faint moving structures like CME leading edges become clearly visible against the static background corona.' },
      ],
    },
  ];
}

export const SOLAR_WIND_PREDICTION = {
  id: 'solar-wind-prediction',
  title: 'Solar wind prediction',
  src: `${SWPC_IMG_BASE}/enlil/latest.jpg`,
  explanation: 'WSA-Enlil model forecast of solar wind density and any Earth-directed CMEs across the inner solar system. The polar plots show the predicted arrival and impact of solar wind structures over the coming days.',
};

export const AURORA_SECTIONS = [
  {
    id: 'aurora-north',
    title: 'Aurora Borealis',
    subtitle: 'Northern Lights',
    src: `${SWPC_IMG_BASE}/ovation/north/latest.jpg`,
    explanation: 'OVATION model forecast for the northern polar aurora. The green oval shows where aurora is most likely visible right now. During quiet conditions (Kp 1–2) it sits above 70°N latitude. At Kp 5 it expands to Canada and Scandinavia; at Kp 8+ it can reach the northern US and central Europe.',
  },
  {
    id: 'aurora-south',
    title: 'Aurora Australis',
    subtitle: 'Southern Lights',
    src: `${SWPC_IMG_BASE}/ovation/south/latest.jpg`,
    explanation: 'OVATION model forecast for the southern polar aurora. The oval is typically offset toward Antarctica due to Earth’s magnetic pole position. Strong storms push it toward southern Australia, New Zealand, and the southern tip of South America.',
  },
];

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