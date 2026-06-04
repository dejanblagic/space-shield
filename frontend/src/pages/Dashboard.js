import React, { useState, useEffect, useMemo, useCallback } from 'react';
import axios from 'axios';
import {
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { useChartTheme } from '../context/ThemeContext';
import { API_BASE_URL } from '../config';

const SWPC_IMG_BASE = 'https://services.swpc.noaa.gov/images/animations';

// Index of SUVI 304 Å in the Sun items array (0-based)
const SUN_DEFAULT_TAB = 5;

// Design tokens (from Figma "Solar weather app")
const COLOR = {
  primary: '#5ea500',
  yellow: '#efb100',
  orange: '#ff6900',
  red: '#fb2c36',
  sky: '#00a6f4',
  blue: '#2b7fff',
  purple: '#ad46ff',
};

function buildImageSections(apiBase) {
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

const SOLAR_WIND_PREDICTION = {
  id: 'solar-wind-prediction',
  title: 'Solar wind prediction',
  src: `${SWPC_IMG_BASE}/enlil/latest.jpg`,
  explanation: 'WSA-Enlil model forecast of solar wind density and any Earth-directed CMEs across the inner solar system. The polar plots show the predicted arrival and impact of solar wind structures over the coming days.',
};

const AURORA_SECTIONS = [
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

const CHART_EXPLANATIONS = {
  solarWind:
    'The solar wind is a stream of charged particles from the Sun. High speeds (above ~500 km/s) can compress Earth’s magnetosphere and increase geomagnetic activity, potentially affecting satellites and power grids.',
  kIndex:
    'The Kp index measures geomagnetic disturbance on a 0–9 scale. Values of 5 or higher indicate a geomagnetic storm; values of 7+ can produce aurora visible at mid-latitudes.',
  protonFlux:
    'Energetic protons from solar events can penetrate spacecraft shielding. Elevated levels pose radiation risks to astronauts and can disrupt satellite electronics and polar radio communications.',
  xrayFlux:
    'Solar X-ray flux indicates flare activity. Flares are classified as A, B, C, M, or X based on peak flux, with X-class flares being the most powerful and capable of causing radio blackouts.',
};

function sortByTimeMs(rows) {
  return [...rows].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime(),
  );
}

const SECTION_TITLE = 'mb-1 text-sm font-bold uppercase tracking-wider text-zinc-900 dark:text-white';
const SECTION_EXPLANATION = 'text-xs text-zinc-500 dark:text-zinc-500';
const SECTION_EXPLANATION_LABEL = 'font-medium text-zinc-700 dark:text-zinc-300';

/** Small inline icons (dependency-free) matching the Figma card headers */
function Icon({ name, className = 'h-4 w-4' }) {
  const common = {
    className,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  };
  switch (name) {
    case 'bolt':
      return (<svg {...common}><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" /></svg>);
    case 'wind':
      return (<svg {...common}><path d="M3 8h11a3 3 0 1 0-3-3" /><path d="M3 16h15a3 3 0 1 1-3 3" /><path d="M3 12h7" /></svg>);
    case 'atom':
      return (<svg {...common}><circle cx="12" cy="12" r="1.5" /><ellipse cx="12" cy="12" rx="10" ry="4.5" /><ellipse cx="12" cy="12" rx="10" ry="4.5" transform="rotate(60 12 12)" /><ellipse cx="12" cy="12" rx="10" ry="4.5" transform="rotate(120 12 12)" /></svg>);
    case 'xray':
      return (<svg {...common}><path d="M12 2v20" /><path d="M5 6c4 3 10 3 14 0" /><path d="M5 18c4-3 10-3 14 0" /></svg>);
    case 'info':
      return (<svg {...common}><circle cx="12" cy="12" r="9" /><path d="M12 16v-4" /><path d="M12 8h.01" /></svg>);
    default:
      return null;
  }
}

const InfoCaption = ({ children }) => (
  <div className="mt-3 flex gap-1.5">
    <span className="mt-0.5 shrink-0 text-zinc-400 dark:text-zinc-600"><Icon name="info" className="h-3.5 w-3.5" /></span>
    <p className={SECTION_EXPLANATION}>
      <span className={SECTION_EXPLANATION_LABEL}>What does this mean?</span>{' '}
      {children}
    </p>
  </div>
);

/** Tabbed image viewer — explanation updates per selected tab */
function ImageSection({ section, imageUrlWithBust, onLightbox }) {
  const [activeIdx, setActiveIdx] = useState(section.defaultTab ?? 0);
  const active = section.items[activeIdx];

  return (
    <div className="rounded-md border border-zinc-200 bg-white dark:border-white/[0.06] dark:bg-[#050505] overflow-hidden">
      <div className="px-4 pt-4 pb-3 border-b border-zinc-100 dark:border-white/[0.04]">
        <h3 className={`${SECTION_TITLE} mb-2`}>{section.title}</h3>
        <div className="flex flex-wrap gap-1">
          {section.items.map((item, idx) => (
            <button
              key={item.label}
              type="button"
              onClick={() => setActiveIdx(idx)}
              className={`px-2 py-0.5 rounded text-[10px] font-medium uppercase tracking-wider transition-colors ${
                idx === activeIdx
                  ? 'bg-cyan-600 text-white dark:bg-accent'
                  : 'text-zinc-500 border border-zinc-200 hover:text-zinc-900 hover:border-zinc-400 dark:border-white/[0.06] dark:text-zinc-400 dark:hover:text-white dark:hover:border-white/[0.15]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={() => onLightbox({ label: `${section.title} — ${active.label}`, src: active.src })}
        className="bg-zinc-100 dark:bg-black w-full flex items-center justify-center cursor-zoom-in group focus:outline-none focus-visible:ring-1 focus-visible:ring-cyan-500 dark:focus-visible:ring-accent"
        style={{ aspectRatio: '16/9' }}
        aria-label={`Open ${active.label} full screen`}
      >
        <img
          key={active.src}
          src={imageUrlWithBust(active.src)}
          alt=""
          className="max-h-full max-w-full object-contain pointer-events-none group-hover:opacity-90 transition-opacity"
          loading="lazy"
        />
      </button>

      {active.explanation && (
        <div className="px-4 py-3 border-t border-zinc-100 dark:border-white/[0.04]">
          <p className={SECTION_EXPLANATION}>
            <span className={SECTION_EXPLANATION_LABEL}>What does this mean?</span>{' '}
            {active.explanation}
          </p>
        </div>
      )}
    </div>
  );
}

/** Single image card (no tabs — one image per card). Used for aurora + solar wind prediction. */
function ImageCard({ section, imageUrlWithBust, onLightbox }) {
  return (
    <div className="rounded-md border border-zinc-200 bg-white dark:border-white/[0.06] dark:bg-[#050505] overflow-hidden">
      <div className="px-4 pt-4 pb-3 border-b border-zinc-100 dark:border-white/[0.04]">
        <h3 className={SECTION_TITLE}>{section.title}</h3>
        {section.subtitle && (
          <p className="text-[10px] uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mt-0.5">{section.subtitle}</p>
        )}
      </div>
      <button
        type="button"
        onClick={() => onLightbox({ label: section.title, src: section.src })}
        className="bg-zinc-100 dark:bg-black w-full flex items-center justify-center cursor-zoom-in group focus:outline-none focus-visible:ring-1 focus-visible:ring-cyan-500 dark:focus-visible:ring-accent"
        style={{ aspectRatio: '1/1' }}
        aria-label={`Open ${section.title} full screen`}
      >
        <img
          src={imageUrlWithBust(section.src)}
          alt=""
          className="max-h-full max-w-full object-contain pointer-events-none group-hover:opacity-90 transition-opacity"
          loading="lazy"
        />
      </button>
      <div className="px-4 py-3 border-t border-zinc-100 dark:border-white/[0.04]">
        <p className={SECTION_EXPLANATION}>
          <span className={SECTION_EXPLANATION_LABEL}>What does this mean?</span>{' '}
          {section.explanation}
        </p>
      </div>
    </div>
  );
}

/** Right-rail bar-chart card (Figma "Solar weather observations" style) */
function RailChartCard({
  title,
  icon,
  value,
  unit,
  data,
  dataKey,
  xKey,
  barColor,
  yTickFormatter,
  xTickFormatter,
  tooltipFormatter,
  tooltipLabel,
  chartTheme,
  chartTooltipProps,
  explanation,
  empty,
  logScale = false,
}) {
  const colorFor = typeof barColor === 'function' ? barColor : () => barColor;
  return (
    <div className="rounded-md border border-zinc-200 bg-white dark:border-white/[0.06] dark:bg-[#050505]">
      <h3 className={`${SECTION_TITLE} px-4 pt-4`}>{title}</h3>
      <div className="px-4 pb-4">
        <div className="mb-3 flex items-center gap-2">
          <span className="text-zinc-400 dark:text-zinc-500"><Icon name={icon} /></span>
          {value != null ? (
            <span className="font-mono text-2xl font-bold leading-none text-zinc-900 dark:text-white">
              {value}
              {unit && <span className="ml-1 font-sans text-xs font-normal text-zinc-400 dark:text-zinc-600">{unit}</span>}
            </span>
          ) : (
            <span className="font-mono text-2xl font-bold leading-none text-zinc-300 dark:text-zinc-700">—</span>
          )}
        </div>

        {data && data.length > 0 ? (
          <ResponsiveContainer width="100%" height={110}>
            <BarChart data={data} margin={{ top: 4, right: 0, left: -8, bottom: 0 }} barCategoryGap={2}>
              <CartesianGrid vertical={false} stroke={chartTheme.grid} />
              <XAxis
                dataKey={xKey}
                tickFormatter={xTickFormatter}
                stroke={chartTheme.axisStroke}
                tick={{ fill: chartTheme.tickFill, fontSize: 9 }}
                interval="preserveStartEnd"
                minTickGap={40}
                tickLine={false}
              />
              <YAxis
                scale={logScale ? 'log' : 'auto'}
                domain={logScale ? ['auto', 'auto'] : [0, 'auto']}
                tickFormatter={yTickFormatter}
                stroke={chartTheme.axisStroke}
                tick={{ fill: chartTheme.tickFill, fontSize: 9 }}
                width={34}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip {...chartTooltipProps} labelFormatter={tooltipLabel} formatter={tooltipFormatter} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
              <Bar dataKey={dataKey} radius={[2, 2, 0, 0]} isAnimationActive={false}>
                {data.map((d, i) => (
                  <Cell key={i} fill={colorFor(d[dataKey], d)} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-[110px] items-center justify-center text-[10px] uppercase tracking-wider text-zinc-400 dark:text-zinc-600">
            {empty || 'No data'}
          </div>
        )}

        <InfoCaption>{explanation}</InfoCaption>
      </div>
    </div>
  );
}

// Color a Kp bar by storm threshold
function kpColor(v) {
  if (v >= 6) return COLOR.red;
  if (v >= 5) return COLOR.orange;
  if (v >= 4) return COLOR.yellow;
  return COLOR.primary;
}

const Dashboard = () => {
  const [currentData, setCurrentData] = useState(null);
  const [recentData, setRecentData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [goesXray, setGoesXray] = useState([]);
  const [goesProton, setGoesProton] = useState([]);
  const [goesLoading, setGoesLoading] = useState(true);
  const [imgBust, setImgBust] = useState(() => Date.now());
  const [imageLightbox, setImageLightbox] = useState(null);

  const imageSections = useMemo(() => buildImageSections(API_BASE_URL), []);

  const imageUrlWithBust = useCallback(
    (src) => {
      const sep = src.includes('?') ? '&' : '?';
      return `${src}${sep}_=${imgBust}`;
    },
    [imgBust],
  );

  const chartPoints = useMemo(() => {
    const sorted = sortByTimeMs(recentData);
    return sorted.map((d) => ({
      ...d,
      tMs: new Date(d.timestamp).getTime(),
    }));
  }, [recentData]);

  const fetchGoesData = useCallback(async () => {
    setGoesLoading(true);
    try {
      const [xrayRes, protonRes] = await Promise.all([
        axios.get(`${API_BASE_URL}/dashboard/goes-xray?window=6h`),
        axios.get(`${API_BASE_URL}/dashboard/goes-protons?window=6h`),
      ]);
      setGoesXray(xrayRes.data.data || []);
      setGoesProton(protonRes.data.data || []);
    } catch (err) {
      console.error('GOES flux fetch error:', err);
    } finally {
      setGoesLoading(false);
    }
  }, []);

  const fetchDashboardData = useCallback(async () => {
    try {
      const [currentRes, recentRes] = await Promise.all([
        axios.get(`${API_BASE_URL}/dashboard/current`),
        axios.get(`${API_BASE_URL}/dashboard/recent?hours=24`),
      ]);
      setCurrentData(currentRes.data.data);
      setRecentData(recentRes.data.data || []);
      setError('');
    } catch (err) {
      console.error('Error fetching observations data:', err);
      setError('Failed to load observations data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
    const interval = setInterval(fetchDashboardData, 60000);
    return () => clearInterval(interval);
  }, [fetchDashboardData]);

  useEffect(() => {
    fetchGoesData();
    const interval = setInterval(fetchGoesData, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [fetchGoesData]);

  useEffect(() => {
    const t = setInterval(() => setImgBust(Date.now()), 10 * 60 * 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!imageLightbox) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setImageLightbox(null);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [imageLightbox]);

  const chartTheme = useChartTheme();

  const chartTooltipProps = useMemo(
    () => ({
      contentStyle: {
        backgroundColor: chartTheme.tooltipBg,
        border: `1px solid ${chartTheme.tooltipBorder}`,
        borderRadius: '4px',
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: '12px',
      },
      labelStyle: { color: chartTheme.tooltipLabel },
      itemStyle: { color: chartTheme.tooltipItem },
    }),
    [chartTheme],
  );

  const timeTick = (v) => new Date(v).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const tooltipTimeLabel = (v) => new Date(v).toLocaleString();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-zinc-400 text-sm font-mono uppercase tracking-wider dark:text-zinc-500">
          Loading...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="rounded border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400">
          {error}
        </div>
      </div>
    );
  }

  const latestProtonFlux = goesProton[goesProton.length - 1]?.flux;
  const latestXrayFlux = goesXray[goesXray.length - 1]?.flux;

  const card =
    'rounded-md border border-zinc-200 bg-white p-5 dark:border-white/[0.06] dark:bg-[#050505]';

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
          Solar weather observations
        </h1>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Main column (Sun/CME + prediction/aurora) */}
        <div className="space-y-6 lg:col-span-2">
          {/* Sun + CME side by side, tabbed */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {imageSections.map((section) => (
              <ImageSection
                key={section.id}
                section={section}
                imageUrlWithBust={imageUrlWithBust}
                onLightbox={setImageLightbox}
              />
            ))}
          </div>

          {/* Solar wind prediction + Aurora (3-up) */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <ImageCard
              section={SOLAR_WIND_PREDICTION}
              imageUrlWithBust={imageUrlWithBust}
              onLightbox={setImageLightbox}
            />
            {AURORA_SECTIONS.map((section) => (
              <ImageCard
                key={section.id}
                section={section}
                imageUrlWithBust={imageUrlWithBust}
                onLightbox={setImageLightbox}
              />
            ))}
          </div>
        </div>

        {/* Right rail — bar-chart indices */}
        <div className="space-y-6 lg:col-span-1">
          <RailChartCard
            title="Planetary K index"
            icon="bolt"
            value={currentData ? currentData.kIndex.toFixed(1) : null}
            data={chartPoints}
            dataKey="kIndex"
            xKey="tMs"
            barColor={kpColor}
            xTickFormatter={timeTick}
            tooltipLabel={tooltipTimeLabel}
            chartTheme={chartTheme}
            chartTooltipProps={chartTooltipProps}
            explanation={CHART_EXPLANATIONS.kIndex}
          />

          <RailChartCard
            title="Solar wind speed"
            icon="wind"
            value={currentData ? currentData.solarWindSpeed.toFixed(0) : null}
            unit="km/s"
            data={chartPoints}
            dataKey="solarWindSpeed"
            xKey="tMs"
            barColor={COLOR.sky}
            xTickFormatter={timeTick}
            tooltipLabel={tooltipTimeLabel}
            chartTooltipProps={chartTooltipProps}
            chartTheme={chartTheme}
            explanation={CHART_EXPLANATIONS.solarWind}
          />

          <RailChartCard
            title="Proton flux"
            icon="atom"
            value={latestProtonFlux != null ? Number(latestProtonFlux).toExponential(1) : null}
            data={goesProton}
            dataKey="flux"
            xKey="t"
            barColor={COLOR.orange}
            logScale
            yTickFormatter={(v) => Number(v).toExponential(0)}
            xTickFormatter={timeTick}
            tooltipLabel={tooltipTimeLabel}
            tooltipFormatter={(value) => [Number(value).toExponential(3), 'Flux']}
            chartTooltipProps={chartTooltipProps}
            chartTheme={chartTheme}
            explanation={CHART_EXPLANATIONS.protonFlux}
            empty={!goesLoading ? 'No proton series' : 'Loading…'}
          />

          <RailChartCard
            title="X-ray flux"
            icon="xray"
            value={latestXrayFlux != null ? Number(latestXrayFlux).toExponential(1) : null}
            data={goesXray}
            dataKey="flux"
            xKey="t"
            barColor={COLOR.purple}
            logScale
            yTickFormatter={(v) => Number(v).toExponential(0)}
            xTickFormatter={timeTick}
            tooltipLabel={tooltipTimeLabel}
            tooltipFormatter={(value) => [Number(value).toExponential(3), 'Flux']}
            chartTooltipProps={chartTooltipProps}
            chartTheme={chartTheme}
            explanation={CHART_EXPLANATIONS.xrayFlux}
            empty={!goesLoading ? 'No X-ray series' : 'Loading…'}
          />
        </div>
      </div>

      {/* Solar Flares */}
      {currentData?.solarFlares && currentData.solarFlares.length > 0 && (
        <div className={`${card} mt-8`}>
          <h3 className="mb-4 text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
            Recent Solar Flares
          </h3>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-zinc-200 dark:divide-white/[0.06]">
              <thead>
                <tr>
                  <th className="px-4 py-2 text-left text-[10px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">Class</th>
                  <th className="px-4 py-2 text-left text-[10px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">Peak Time</th>
                  <th className="px-4 py-2 text-left text-[10px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">Active Region</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-white/[0.04]">
                {currentData.solarFlares.map((flare) => (
                  <tr
                    key={`${flare.class}-${flare.peakTime}-${flare.activeRegion}`}
                    className="hover:bg-zinc-50 dark:hover:bg-white/[0.02] transition-colors"
                  >
                    <td className="whitespace-nowrap px-4 py-3 text-sm font-mono font-medium text-zinc-900 dark:text-white">{flare.class}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-mono text-zinc-500">{new Date(flare.peakTime).toLocaleString()}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-mono text-zinc-500">{flare.activeRegion}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Lightbox */}
      {imageLightbox && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lightbox-title"
          onClick={() => setImageLightbox(null)}
        >
          <div
            className="relative flex flex-col bg-white dark:bg-black rounded-md overflow-hidden border border-zinc-200 dark:border-white/[0.08]"
            style={{ width: '95vw', height: '95vh' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-zinc-200 dark:border-white/[0.06] shrink-0">
              <h3
                id="lightbox-title"
                className="text-xs font-medium uppercase tracking-wider text-zinc-700 dark:text-zinc-300 truncate pr-2"
              >
                {imageLightbox.label}
              </h3>
              <button
                type="button"
                onClick={() => setImageLightbox(null)}
                className="shrink-0 rounded p-2 text-zinc-400 hover:text-zinc-900 dark:text-zinc-500 dark:hover:text-white transition-colors focus:outline-none"
                aria-label="Close"
              >
                <span className="text-xl leading-none" aria-hidden>&times;</span>
              </button>
            </div>
            <div className="flex-1 min-h-0 flex items-center justify-center p-4 bg-zinc-50 dark:bg-black">
              <img
                src={imageUrlWithBust(imageLightbox.src)}
                alt={imageLightbox.label}
                className="max-w-full max-h-full object-contain"
              />
            </div>
            <p className="text-[10px] text-zinc-400 dark:text-zinc-600 px-4 py-2 border-t border-zinc-200 dark:border-white/[0.06] shrink-0 uppercase tracking-wider">
              Esc to close
            </p>
          </div>
        </div>
      )}

      <footer className="mt-10 border-t border-zinc-200 dark:border-white/[0.06] pt-6 text-[10px] text-zinc-400 dark:text-zinc-600 uppercase tracking-wider">
        Data:{' '}
        <a
          href="https://www.swpc.noaa.gov/"
          target="_blank"
          rel="noopener noreferrer"
          className="text-cyan-600 hover:text-cyan-500 transition-colors dark:text-accent dark:hover:text-accent-light"
        >
          NOAA / SWPC
        </a>
        {' '}&middot; RTSW, K-index, GOES X-ray &amp; proton products. Not affiliated with NOAA.
      </footer>
    </div>
  );
};

export default Dashboard;
