import React, { useState, useEffect, useMemo, useCallback } from 'react';
import axios from 'axios';
import { useChartTheme } from '../context/ThemeContext';
import { API_BASE_URL } from '../config';
import { buildImageSections, SOLAR_WIND_PREDICTION, AURORA_SECTIONS } from '../observations/catalog';
import { sortByTimeMs } from '../observations/styles';
import ImageSection from '../observations/ImageSection';
import ImageCard from '../observations/ImageCard';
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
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

      <SolarFlaresTable flares={currentData?.solarFlares} />

      <ImageLightbox
        lightbox={imageLightbox}
        imageUrlWithBust={imageUrlWithBust}
        onClose={() => setImageLightbox(null)}
      />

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