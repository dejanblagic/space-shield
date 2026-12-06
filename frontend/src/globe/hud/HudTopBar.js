import React from 'react';
import TickerItem from './TickerItem';

export default function HudTopBar({ data, liveTime, magnetopauseDistance, stormForecast }) {
  const riskStatus = data?.riskStatus || 'Safe';
  const dotColor = { Danger: 'bg-red-500', Caution: 'bg-yellow-500', Safe: 'bg-emerald-500' };
  const textColor = { Danger: 'text-red-500', Caution: 'text-yellow-400', Safe: 'text-emerald-400' };
  const borderColor = { Danger: 'border-red-500/30', Caution: 'border-yellow-500/30', Safe: 'border-emerald-500/30' };

  return (
    <div className="absolute top-0 left-0 right-0 z-10 pointer-events-none">
      {/* Ticker bar */}
      <div className="flex items-center justify-between px-4 py-2 bg-black/60 backdrop-blur-md border-b border-white/[0.07]">
        <div className="flex items-center gap-6">
          <div className={`flex items-center gap-2 px-3 py-1 rounded border ${borderColor[riskStatus]} bg-black/40`}>
            <span className={`text-xs font-bold uppercase tracking-wider ${textColor[riskStatus]}`}>
              {riskStatus === 'Safe' ? 'NOMINAL' : riskStatus === 'Caution' ? 'ELEVATED' : 'CRITICAL'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${dotColor[riskStatus]} animate-pulse`} />
            <span className="text-[10px] font-mono uppercase tracking-widest text-emerald-400">Live Tracking</span>
          </div>
        </div>
        <div className="text-[10px] font-mono text-zinc-400">
          {liveTime}
        </div>
      </div>

      {/* Stock-ticker-style data bar */}
      <div className="flex items-center gap-6 px-4 py-1.5 bg-black/40 border-b border-white/[0.05] overflow-x-auto">
        {data && (
          <>
            <TickerItem
              label="WIND"
              value={`${data.solarWindSpeed?.toFixed(0) || '---'}`}
              unit="km/s"
              change={data.solarWindSpeed > 500 ? 'up' : 'neutral'}
            />
            <TickerItem
              label="KP"
              value={data.kIndex?.toFixed(1) || '---'}
              change={data.kIndex >= 5 ? 'up' : data.kIndex >= 3 ? 'neutral' : 'down'}
            />
            <TickerItem
              label="DRAG"
              value={data.atmosphericDrag?.toFixed(2) || '---'}
              change={data.atmosphericDrag > 2.0 ? 'up' : 'neutral'}
            />
            <TickerItem
              label="FLARES"
              value={`${data.solarFlares?.length || 0}`}
              change={data.solarFlares?.length > 0 ? 'up' : 'neutral'}
            />
            <TickerItem
              label="SHIELD"
              value={magnetopauseDistance?.toFixed(1) || '---'}
              unit="Rₑ"
              change={magnetopauseDistance != null && magnetopauseDistance < 7 ? 'up' : 'neutral'}
            />
            {stormForecast && (() => {
              const h = Math.floor((stormForecast.msUntilPeak || 0) / 3_600_000);
              const m = Math.floor(((stormForecast.msUntilPeak || 0) % 3_600_000) / 60_000);
              return (
                <TickerItem
                  label="⚡ STORM"
                  value={h > 0 ? `in ~${h}h` : h === 0 && m > 0 ? `in ~${m}m` : 'now'}
                  unit={`Kp${stormForecast.peakKp?.toFixed(1)}`}
                  change="up"
                />
              );
            })()}
          </>
        )}
      </div>
    </div>
  );
}