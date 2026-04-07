import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import axios from 'axios';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { useSettings } from '../context/SettingsContext';
import { useChartTheme } from '../context/ThemeContext';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';

const SWPC_IMG_BASE = 'https://services.swpc.noaa.gov/images/animations';

/** GOES-19 SUVI EUV channels (full-disk), plus composite map */
const SUVI_PRIMARY = [
  { wl: '094', label: 'SUVI 94 Å' },
  { wl: '131', label: 'SUVI 131 Å' },
  { wl: '171', label: 'SUVI 171 Å' },
  { wl: '195', label: 'SUVI 195 Å' },
  { wl: '284', label: 'SUVI 284 Å' },
  { wl: '304', label: 'SUVI 304 Å' },
];

/** SDO latest disk images (proxied in backend — avoids browser CORS) */
const SDO_PROXY_WL = [
  { code: '0171', label: 'SDO / AIA 171 Å' },
  { code: '0193', label: 'SDO / AIA 193 Å' },
  { code: '0304', label: 'SDO / AIA 304 Å' },
  { code: '1700', label: 'SDO / AIA 1700 Å' },
  { code: 'HMIBC', label: 'SDO / HMI line-of-sight magnetogram' },
  { code: 'HMIIF', label: 'SDO / HMI continuum' },
];

function buildLiveImageSections(apiBase) {
  const sunSwpc = SUVI_PRIMARY.map(({ wl, label }) => ({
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

  const sunSdo = SDO_PROXY_WL.map(({ code, label }) => ({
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
      title: 'Aurora',
      blurb: 'OVATION auroral oval — latest frame.',
      items: aurora,
    },
  ];
}

function sortByTimeMs(rows) {
  return [...rows].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime(),
  );
}

const RISK_STYLES = {
  Danger: 'border-red-300 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400',
  Caution: 'border-yellow-300 bg-yellow-50 text-yellow-700 dark:border-yellow-500/30 dark:bg-yellow-500/10 dark:text-yellow-400',
  Safe: 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-400',
};

const RISK_DOT = {
  Danger: 'bg-red-500',
  Caution: 'bg-yellow-500',
  Safe: 'bg-emerald-500',
};

const Dashboard = () => {
  const { settings } = useSettings();
  const lastNotifiedRef = useRef(null);
  const [currentData, setCurrentData] = useState(null);
  const [recentData, setRecentData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [lastSynced, setLastSynced] = useState(null);
  const [goesXray, setGoesXray] = useState([]);
  const [goesProton, setGoesProton] = useState([]);
  const [goesMeta, setGoesMeta] = useState({ xrayBand: '', protonBand: '' });
  const [goesError, setGoesError] = useState('');
  const [goesLoading, setGoesLoading] = useState(true);
  const [imgBust, setImgBust] = useState(() => Date.now());
  const [imageLightbox, setImageLightbox] = useState(null);

  const liveImageSections = useMemo(
    () => buildLiveImageSections(API_BASE_URL),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const imageUrlWithBust = useCallback((src) => {
    const sep = src.includes('?') ? '&' : '?';
    return `${src}${sep}_=${imgBust}`;
  }, [imgBust]);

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
      setGoesMeta({
        xrayBand: xrayRes.data.band || '',
        protonBand: protonRes.data.band || '',
      });
      setGoesError('');
    } catch (err) {
      console.error('GOES flux fetch error:', err);
      setGoesError('Could not load GOES X-ray / proton flux (NOAA SWPC may be unavailable).');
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
      console.error('Error fetching dashboard data:', err);
      setError('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  }, []);

  const handleSync = useCallback(async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      await axios.post(`${API_BASE_URL}/dashboard/sync`, {});
      setLastSynced(new Date());
      await fetchDashboardData();
    } catch (err) {
      console.error('Sync error:', err);
    } finally {
      setSyncing(false);
    }
  }, [syncing, fetchDashboardData]);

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

  // Browser notifications when conditions exceed user thresholds
  useEffect(() => {
    if (!currentData) return;
    if (!settings.browserNotifications) return;
    if (!('Notification' in window) || Notification.permission !== 'granted') return;

    const dataTs = currentData.timestamp;
    if (lastNotifiedRef.current === dataTs) return;

    const { solarWindSpeed, kIndex, riskStatus } = currentData;
    const messages = [];

    if (riskStatus === 'Danger') {
      messages.push('Risk status: DANGER');
    } else {
      if (solarWindSpeed > settings.solarWindSpeed) {
        messages.push(`Solar wind ${solarWindSpeed.toFixed(0)} km/s exceeds threshold (${settings.solarWindSpeed} km/s)`);
      }
      if (kIndex >= settings.kIndex) {
        messages.push(`K-index ${kIndex.toFixed(1)} meets threshold (${settings.kIndex})`);
      }
    }

    if (messages.length > 0) {
      lastNotifiedRef.current = dataTs;
      // eslint-disable-next-line no-new
      new Notification('Space Weather Alert — Sunshell', {
        body: messages.join('\n'),
        icon: '/favicon.ico',
      });
    }
  }, [currentData, settings]);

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

  const axisTimeProps = useMemo(
    () => ({
      dataKey: 'tMs',
      type: 'number',
      domain: ['dataMin', 'dataMax'],
      tickFormatter: (v) => new Date(v).toLocaleTimeString(),
      stroke: chartTheme.axisStroke,
      tick: { fill: chartTheme.tickFill, fontSize: 11 },
    }),
    [chartTheme],
  );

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

  const tooltipTimeLabel = (v) => new Date(v).toLocaleString();

  const card = 'rounded-md border border-zinc-200 bg-white p-5 dark:border-white/[0.06] dark:bg-[#050505]';

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-zinc-400 text-sm font-mono uppercase tracking-wider dark:text-zinc-500">Loading...</div>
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

  if (!currentData) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="rounded border border-cyan-300 bg-cyan-50 px-4 py-3 text-sm text-cyan-700 dark:border-cyan-500/20 dark:bg-cyan-500/5 dark:text-cyan-400 flex items-center justify-between gap-4">
          <span>No data available yet.</span>
          <button
            type="button"
            onClick={handleSync}
            disabled={syncing}
            className="flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium uppercase tracking-wider border border-cyan-300 hover:bg-cyan-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed dark:border-cyan-500/30 dark:hover:bg-cyan-500/10"
          >
            <svg
              className={`h-3 w-3 ${syncing ? 'animate-spin' : ''}`}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M21 12a9 9 0 1 1-6.219-8.56" />
            </svg>
            {syncing ? 'Syncing...' : 'Sync Now'}
          </button>
        </div>
      </div>
    );
  }

  const riskStyle = RISK_STYLES[currentData.riskStatus] || RISK_STYLES.Safe;
  const riskDot = RISK_DOT[currentData.riskStatus] || RISK_DOT.Safe;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-1 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold uppercase tracking-wide text-zinc-900 dark:text-white">
          Space Weather Dashboard
        </h1>
        <button
          type="button"
          onClick={handleSync}
          disabled={syncing}
          className="flex items-center gap-2 rounded px-3 py-1.5 text-xs font-medium uppercase tracking-wider border border-zinc-200 text-zinc-500 hover:text-zinc-900 hover:border-zinc-400 transition-colors disabled:opacity-50 disabled:cursor-not-allowed dark:border-white/[0.08] dark:text-zinc-400 dark:hover:text-white dark:hover:border-white/[0.2]"
        >
          <svg
            className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M21 12a9 9 0 1 1-6.219-8.56" />
          </svg>
          {syncing ? 'Syncing...' : 'Sync'}
        </button>
      </div>
      <p className="mb-8 text-xs text-zinc-500">
        Data from{' '}
        <a
          href="https://www.swpc.noaa.gov/"
          target="_blank"
          rel="noopener noreferrer"
          className="text-cyan-600 hover:text-cyan-500 transition-colors dark:text-accent dark:hover:text-accent-light"
        >
          NOAA SWPC
        </a>
        {lastSynced && (
          <span className="ml-3 text-zinc-400 dark:text-zinc-600">
            · Last synced {lastSynced.toLocaleTimeString()}
          </span>
        )}
      </p>

      {/* Risk Status Banner */}
      <div className={`border rounded-md mb-8 p-5 ${riskStyle}`}>
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2.5 mb-1">
              <span className={`w-2 h-2 rounded-full ${riskDot} animate-pulse`} />
              <h2 className="text-lg font-bold uppercase tracking-wider">
                {currentData.riskStatus}
              </h2>
            </div>
            <p className="text-xs font-mono text-zinc-500">
              {new Date(currentData.timestamp).toLocaleString()}
            </p>
          </div>
        </div>
      </div>

      {/* Current Metrics */}
      <div className="mb-8 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Solar Wind Speed', value: currentData.solarWindSpeed.toFixed(0), unit: 'km/s' },
          { label: 'K-Index', value: currentData.kIndex.toFixed(1), unit: '' },
          { label: 'Atmospheric Drag', value: currentData.atmosphericDrag.toFixed(2), unit: '' },
          { label: 'Solar Flares', value: currentData.solarFlares?.length || 0, unit: 'recent' },
        ].map((metric) => (
          <div key={metric.label} className={card}>
            <h3 className="text-[10px] font-medium uppercase tracking-wider text-zinc-400 mb-3 dark:text-zinc-500">
              {metric.label}
            </h3>
            <p className="text-3xl font-mono font-bold text-zinc-900 dark:text-white">
              {metric.value}
              {metric.unit && (
                <span className="text-sm font-sans font-normal text-zinc-400 ml-1.5 dark:text-zinc-600">{metric.unit}</span>
              )}
            </p>
          </div>
        ))}
      </div>

      {/* Live imagery */}
      <div className="mb-8">
        <h2 className="mb-1 text-sm font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
          Live Observations
        </h2>
        <p className="mb-4 text-xs text-zinc-500 dark:text-zinc-600">
          NOAA SWPC latest frames, SDO/GONG/JSOC via this app&apos;s API (CORS-safe) &middot;{' '}
          <a
            href="https://www.swpc.noaa.gov/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-cyan-600 hover:text-cyan-500 transition-colors dark:text-accent dark:hover:text-accent-light"
          >
            Full animations
          </a>
        </p>
        {liveImageSections.map((section) => (
          <div key={section.id} className="mb-10 last:mb-0">
            <h3 className="mb-1 text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-zinc-200">
              {section.title}
            </h3>
            {section.blurb && (
              <p className="mb-3 text-[11px] text-zinc-500 dark:text-zinc-600">{section.blurb}</p>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {section.items.map((item) => (
                <div
                  key={`${section.id}-${item.label}`}
                  className="overflow-hidden rounded-md border border-zinc-200 bg-white dark:border-white/[0.06] dark:bg-[#050505]"
                >
                  <div className="px-3 py-2 text-[10px] font-medium uppercase tracking-wider text-zinc-400 border-b border-zinc-100 dark:text-zinc-500 dark:border-white/[0.04]">
                    {item.label}
                  </div>
                  <button
                    type="button"
                    onClick={() => setImageLightbox({ label: item.label, src: item.src })}
                    className="bg-zinc-100 dark:bg-black aspect-video w-full flex items-center justify-center cursor-zoom-in group focus:outline-none focus-visible:ring-1 focus-visible:ring-cyan-500 dark:focus-visible:ring-accent"
                    aria-label={`Open ${item.label} full screen`}
                  >
                    <img
                      src={imageUrlWithBust(item.src)}
                      alt=""
                      className="max-h-full max-w-full object-contain pointer-events-none group-hover:opacity-90 transition-opacity"
                      loading="lazy"
                    />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {imageLightbox && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="live-obs-lightbox-title"
          onClick={() => setImageLightbox(null)}
        >
          <div
            className="relative flex flex-col bg-white dark:bg-black rounded-md overflow-hidden border border-zinc-200 dark:border-white/[0.08]"
            style={{ width: '95vw', height: '95vh', maxWidth: '95vw', maxHeight: '95vh' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-zinc-200 dark:border-white/[0.06] shrink-0">
              <h3 id="live-obs-lightbox-title" className="text-xs font-medium uppercase tracking-wider text-zinc-700 dark:text-zinc-300 truncate pr-2">
                {imageLightbox.label}
              </h3>
              <button
                type="button"
                onClick={() => setImageLightbox(null)}
                className="shrink-0 rounded p-2 text-zinc-400 hover:text-zinc-900 dark:text-zinc-500 dark:hover:text-white transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-cyan-500"
                aria-label="Close full screen image"
              >
                <span className="text-xl leading-none" aria-hidden>×</span>
              </button>
            </div>
            <div className="flex-1 min-h-0 flex items-center justify-center p-2 sm:p-4 bg-zinc-50 dark:bg-black">
              <img
                src={imageUrlWithBust(imageLightbox.src)}
                alt={imageLightbox.label}
                className="max-w-full max-h-full w-auto h-auto object-contain"
              />
            </div>
            <p className="text-[10px] text-zinc-400 dark:text-zinc-600 px-4 py-2 border-t border-zinc-200 dark:border-white/[0.06] shrink-0 uppercase tracking-wider">
              Esc to close
            </p>
          </div>
        </div>
      )}

      {/* GOES flux charts */}
      <div className="mb-8">
        <h2 className="mb-4 text-sm font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
          GOES Flux (6h)
        </h2>
        {goesError && (
          <div className="mb-4 rounded border border-yellow-300 bg-yellow-50 px-4 py-3 text-xs text-yellow-700 dark:border-yellow-500/20 dark:bg-yellow-500/5 dark:text-yellow-400">
            {goesError}
          </div>
        )}
        {goesLoading && !goesError && (
          <p className="mb-4 text-xs text-zinc-400 font-mono dark:text-zinc-500">Loading GOES data...</p>
        )}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <div className={card}>
            <h3 className="mb-1 text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-white">X-ray Flux</h3>
            {goesMeta.xrayBand && (
              <p className="mb-3 text-[10px] text-zinc-400 font-mono dark:text-zinc-600">
                {goesMeta.xrayBand} · W/m²
              </p>
            )}
            {goesXray.length > 0 ? (
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={goesXray}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} />
                  <XAxis
                    dataKey="t"
                    type="number"
                    domain={['dataMin', 'dataMax']}
                    tickFormatter={(v) => new Date(v).toLocaleTimeString()}
                    stroke={chartTheme.axisStroke}
                    tick={{ fill: chartTheme.tickFill, fontSize: 10 }}
                  />
                  <YAxis
                    scale="log"
                    domain={['auto', 'auto']}
                    tickFormatter={(v) => v.toExponential(1)}
                    stroke={chartTheme.axisStroke}
                    tick={{ fill: chartTheme.tickFill, fontSize: 10 }}
                  />
                  <Tooltip
                    {...chartTooltipProps}
                    labelFormatter={tooltipTimeLabel}
                    formatter={(value) => [Number(value).toExponential(3), 'Flux']}
                  />
                  <Legend wrapperStyle={{ color: chartTheme.legend, fontSize: '11px' }} />
                  <Line type="monotone" dataKey="flux" stroke="#a78bfa" strokeWidth={1.5} name="X-ray" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              !goesLoading && (
                <p className="text-xs text-zinc-400 dark:text-zinc-600">No X-ray series available.</p>
              )
            )}
          </div>
          <div className={card}>
            <h3 className="mb-1 text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-white">Proton Flux</h3>
            {goesMeta.protonBand && (
              <p className="mb-3 text-[10px] text-zinc-400 font-mono dark:text-zinc-600">
                {goesMeta.protonBand} · protons/(cm²·s·sr)
              </p>
            )}
            {goesProton.length > 0 ? (
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={goesProton}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} />
                  <XAxis
                    dataKey="t"
                    type="number"
                    domain={['dataMin', 'dataMax']}
                    tickFormatter={(v) => new Date(v).toLocaleTimeString()}
                    stroke={chartTheme.axisStroke}
                    tick={{ fill: chartTheme.tickFill, fontSize: 10 }}
                  />
                  <YAxis
                    scale="log"
                    domain={['auto', 'auto']}
                    tickFormatter={(v) => v.toExponential(1)}
                    stroke={chartTheme.axisStroke}
                    tick={{ fill: chartTheme.tickFill, fontSize: 10 }}
                  />
                  <Tooltip
                    {...chartTooltipProps}
                    labelFormatter={tooltipTimeLabel}
                    formatter={(value) => [Number(value).toExponential(3), 'Flux']}
                  />
                  <Legend wrapperStyle={{ color: chartTheme.legend, fontSize: '11px' }} />
                  <Line type="monotone" dataKey="flux" stroke="#f87171" strokeWidth={1.5} name="Protons" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              !goesLoading && (
                <p className="text-xs text-zinc-400 dark:text-zinc-600">No proton series available.</p>
              )
            )}
          </div>
        </div>
      </div>

      {/* Historical charts */}
      <div className="mb-8 grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className={card}>
          <h3 className="mb-4 text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
            Solar Wind Speed (24h)
          </h3>
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={chartPoints}>
              <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} />
              <XAxis {...axisTimeProps} />
              <YAxis stroke={chartTheme.axisStroke} tick={{ fill: chartTheme.tickFill, fontSize: 10 }} />
              <Tooltip {...chartTooltipProps} labelFormatter={tooltipTimeLabel} />
              <Legend wrapperStyle={{ color: chartTheme.legend, fontSize: '11px' }} />
              <Line
                type="monotone"
                dataKey="solarWindSpeed"
                stroke="#06b6d4"
                strokeWidth={1.5}
                name="Wind Speed (km/s)"
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className={card}>
          <h3 className="mb-4 text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-white">K-Index (24h)</h3>
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={chartPoints}>
              <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} />
              <XAxis {...axisTimeProps} />
              <YAxis stroke={chartTheme.axisStroke} tick={{ fill: chartTheme.tickFill, fontSize: 10 }} />
              <Tooltip {...chartTooltipProps} labelFormatter={tooltipTimeLabel} />
              <Legend wrapperStyle={{ color: chartTheme.legend, fontSize: '11px' }} />
              <Line
                type="monotone"
                dataKey="kIndex"
                stroke="#fbbf24"
                strokeWidth={1.5}
                name="K-Index"
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Solar Flares */}
      {currentData.solarFlares && currentData.solarFlares.length > 0 && (
        <div className={`${card} mb-8`}>
          <h3 className="mb-4 text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
            Recent Solar Flares
          </h3>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-zinc-200 dark:divide-white/[0.06]">
              <thead>
                <tr>
                  <th className="px-4 py-2 text-left text-[10px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                    Class
                  </th>
                  <th className="px-4 py-2 text-left text-[10px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                    Peak Time
                  </th>
                  <th className="px-4 py-2 text-left text-[10px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                    Active Region
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-white/[0.04]">
                {currentData.solarFlares.map((flare, index) => (
                  <tr key={index} className="hover:bg-zinc-50 dark:hover:bg-white/[0.02] transition-colors">
                    <td className="whitespace-nowrap px-4 py-3 text-sm font-mono font-medium text-zinc-900 dark:text-white">
                      {flare.class}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-mono text-zinc-500">
                      {new Date(flare.peakTime).toLocaleString()}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-mono text-zinc-500">
                      {flare.activeRegion}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <footer className="border-t border-zinc-200 dark:border-white/[0.06] pt-6 text-[10px] text-zinc-400 dark:text-zinc-600 uppercase tracking-wider">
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
