import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useChartTheme } from '../context/ThemeContext';
import { API_BASE_URL } from '../config';
import { buildLiveImageSections } from '../observations/catalog';
import { sortByTimeMs } from '../observations/styles';
import LiveObservationsGrid from '../observations/LiveObservationsGrid';
import SectionLeadIn from '../observations/SectionLeadIn';
import ImageLightbox from '../observations/ImageLightbox';
import ObservationsChartsRail from '../observations/ObservationsChartsRail';
import SolarFlaresTable from '../observations/SolarFlaresTable';
import { useObservationsData } from '../observations/useObservationsData';

const Dashboard = () => {
  const [imgBust, setImgBust] = useState(() => Date.now());
  const [imageLightbox, setImageLightbox] = useState(null);

  const {
    currentData,
    recentData,
    loading,
    error,
    goesXray,
    goesProton,
    goesLoading,
  } = useObservationsData();

  const liveImageSections = useMemo(() => buildLiveImageSections(API_BASE_URL), []);
  const firstImageSection = liveImageSections[0];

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

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
          Solar weather observations
        </h1>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:gap-8 lg:items-start">
        <div className="order-2 lg:order-none lg:col-span-2">
          <LiveObservationsGrid
            sections={liveImageSections}
            imageUrlWithBust={imageUrlWithBust}
            onLightbox={setImageLightbox}
          />
        </div>

        <div className="order-1 lg:order-none lg:col-span-1 lg:sticky lg:top-[3.75rem]">
          {firstImageSection && (
            <SectionLeadIn
              title={firstImageSection.title}
              blurb={firstImageSection.blurb}
              className="mb-0 hidden lg:invisible lg:pointer-events-none lg:select-none lg:block"
              aria-hidden
            />
          )}
          <ObservationsChartsRail
            currentData={currentData}
            chartPoints={chartPoints}
            goesProton={goesProton}
            goesXray={goesXray}
            goesLoading={goesLoading}
            chartTheme={chartTheme}
            chartTooltipProps={chartTooltipProps}
            timeTick={timeTick}
            tooltipTimeLabel={tooltipTimeLabel}
          />
        </div>
      </div>

      <SolarFlaresTable flares={currentData?.solarFlares} />

      <ImageLightbox
        lightbox={imageLightbox}
        imageUrlWithBust={imageUrlWithBust}
        onClose={() => setImageLightbox(null)}
      />

      <footer className="mt-10 border-t border-zinc-200 dark:border-white/[0.06] pt-6 text-[10px] text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">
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