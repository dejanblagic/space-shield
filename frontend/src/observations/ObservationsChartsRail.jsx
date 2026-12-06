import React from 'react';
import RailChartCard from './RailChartCard';
import { CHART_EXPLANATIONS, COLOR } from './catalog';

function kpColor(v) {
  if (v >= 6) return COLOR.red;
  if (v >= 5) return COLOR.orange;
  if (v >= 4) return COLOR.yellow;
  return COLOR.primary;
}

export default function ObservationsChartsRail({
  currentData,
  chartPoints,
  goesProton,
  goesXray,
  goesLoading,
  chartTheme,
  chartTooltipProps,
  timeTick,
  tooltipTimeLabel,
}) {
  const latestProtonFlux = goesProton[goesProton.length - 1]?.flux;
  const latestXrayFlux = goesXray[goesXray.length - 1]?.flux;

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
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
  );
}