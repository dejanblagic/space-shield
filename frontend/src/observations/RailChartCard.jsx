import React from 'react';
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
import Icon from './Icon';
import InfoCaption from './InfoCaption';
import { OBS_CARD_SHELL, SECTION_TITLE } from './styles';

export default function RailChartCard({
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
    <div className={OBS_CARD_SHELL}>
      <div className="border-b border-zinc-100 px-3 py-2 dark:border-white/[0.05]">
        <h3 className={`${SECTION_TITLE} mb-0`}>{title}</h3>
      </div>
      <div className="px-3 pb-3 pt-2">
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