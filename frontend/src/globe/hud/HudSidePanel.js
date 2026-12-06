import React, { useMemo } from 'react';

export default function HudSidePanel({ data, viewMode, setViewMode, showMagnetosphere, setShowMagnetosphere, magnetopauseDistance, stormForecast }) {
  const kIndex = data?.kIndex || 0;
  const riskStatus = data?.riskStatus || 'Safe';

  // Aurora visibility based on K-index
  const auroraVisibility = useMemo(() => {
    if (kIndex >= 8) return { text: 'Visible to ~30° latitude', level: 'EXTREME' };
    if (kIndex >= 6) return { text: 'Visible to ~45° latitude', level: 'HIGH' };
    if (kIndex >= 4) return { text: 'Visible to ~55° latitude', level: 'MODERATE' };
    if (kIndex >= 2) return { text: 'Visible near polar regions', level: 'LOW' };
    return { text: 'Minimal activity', level: 'QUIET' };
  }, [kIndex]);

  if (!data) return null;

  const levelColors = {
    EXTREME: 'text-red-400 border-red-500/30',
    HIGH: 'text-orange-400 border-orange-500/30',
    MODERATE: 'text-yellow-400 border-yellow-500/30',
    LOW: 'text-cyan-400 border-cyan-500/30',
    QUIET: 'text-emerald-400 border-emerald-500/30',
  };

  return (
    <div className="absolute right-4 top-24 z-10 w-56 pointer-events-auto">
      <div className="rounded border border-white/[0.08] bg-black/70 backdrop-blur-md overflow-hidden">
        <div className="px-3 py-2 border-b border-white/[0.06] flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 animate-pulse" />
          <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-white/70">
            Geomagnetic Activity
          </span>
        </div>

        <div className="p-3 space-y-3">
          <div className="rounded border border-white/[0.06] bg-black/40 px-2.5 py-2">
            <div className="flex items-center justify-between mb-1">
              <div className="text-[10px] font-mono uppercase text-zinc-500">View mode</div>
              <div className="text-[9px] font-mono text-zinc-600 uppercase tracking-wider">
                {viewMode === 'forecast' ? 'FORECAST' : 'CURTAINS'}
              </div>
            </div>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setViewMode('curtains')}
                className={`flex-1 rounded px-2 py-1 text-[10px] font-mono font-bold uppercase tracking-wider border transition ${
                  viewMode === 'curtains'
                    ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                    : 'bg-black/30 text-zinc-400 border-white/[0.08] hover:border-white/[0.14]'
                }`}
              >
                Curtains
              </button>
              <button
                type="button"
                onClick={() => setViewMode('forecast')}
                className={`flex-1 rounded px-2 py-1 text-[10px] font-mono font-bold uppercase tracking-wider border transition ${
                  viewMode === 'forecast'
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : 'bg-black/30 text-zinc-400 border-white/[0.08] hover:border-white/[0.14]'
                }`}
              >
                Forecast
              </button>
            </div>
          </div>

          {/* K-Index gauge */}
          <div>
            <div className="flex items-baseline justify-between mb-1">
              <span className="text-[10px] font-mono uppercase text-zinc-500">K-Index</span>
              <span className="text-lg font-mono font-bold text-white">{kIndex.toFixed(1)}</span>
            </div>
            <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-1000"
                style={{
                  width: `${(kIndex / 9) * 100}%`,
                  background: riskStatus === 'Danger'
                    ? 'linear-gradient(90deg, #ef4444, #dc2626)'
                    : riskStatus === 'Caution'
                    ? 'linear-gradient(90deg, #f59e0b, #d97706)'
                    : 'linear-gradient(90deg, #06b6d4, #0891b2)',
                }}
              />
            </div>
          </div>

          {/* Aurora forecast */}
          <div className={`rounded border px-2.5 py-2 ${levelColors[auroraVisibility.level]}`}>
            <div className="flex items-center justify-between mb-0.5">
              <div className="text-[10px] font-mono font-bold uppercase tracking-wider">
                Aurora — {auroraVisibility.level}
              </div>
              <div className="text-[9px] font-mono text-zinc-600 uppercase tracking-wider">OVATION</div>
            </div>
            <div className="text-[10px] font-mono text-zinc-400">
              {auroraVisibility.text}
            </div>
          </div>

          {/* Magnetosphere toggle */}
          <div className="rounded border border-white/[0.06] bg-black/40 px-2.5 py-2">
            <div className="flex items-center justify-between mb-1">
              <div className="text-[10px] font-mono uppercase text-zinc-500">Magnetosphere</div>
            </div>
            <button
              type="button"
              onClick={() => setShowMagnetosphere(prev => !prev)}
              className={`w-full rounded px-2 py-1 text-[10px] font-mono font-bold uppercase tracking-wider border transition ${
                showMagnetosphere
                  ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                  : 'bg-black/30 text-zinc-400 border-white/[0.08] hover:border-white/[0.14]'
              }`}
            >
              {showMagnetosphere ? 'ON' : 'OFF'}
            </button>
            {showMagnetosphere && (
              <div className="mt-2 space-y-1.5">
                {/* Legend: what the two boundary colours mean */}
                <div className="flex items-center gap-2">
                  <span className="w-3 h-0.5 bg-cyan-400 rounded-full shrink-0" />
                  <span className="text-[10px] font-mono text-zinc-400">
                    Now&nbsp;
                    {magnetopauseDistance != null && (
                      <span className="text-white font-bold">{magnetopauseDistance.toFixed(1)} Rₑ</span>
                    )}
                  </span>
                </div>
                {stormForecast && (
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-0.5 bg-orange-400 rounded-full shrink-0" style={{background:'repeating-linear-gradient(90deg,#fb923c 0 4px,transparent 4px 8px)'}} />
                    <span className="text-[10px] font-mono text-zinc-400">
                      Storm&nbsp;
                      <span className="text-orange-300 font-bold">{stormForecast.expectedR_mp?.toFixed(1)} Rₑ</span>
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Incoming storm forecast */}
          {stormForecast && (
            <div className="rounded border border-orange-500/25 bg-orange-500/5 px-2.5 py-2">
              <div className="flex items-center justify-between mb-1.5">
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-orange-400">
                  ⚡ Incoming Storm
                </div>
                <div className={`text-[9px] font-mono uppercase px-1.5 py-0.5 rounded border ${
                  stormForecast.severity === 'Extreme' ? 'text-red-400 border-red-500/40 bg-red-500/10' :
                  stormForecast.severity === 'Severe'  ? 'text-orange-400 border-orange-500/40 bg-orange-500/10' :
                  'text-yellow-400 border-yellow-500/40 bg-yellow-500/10'
                }`}>{stormForecast.severity}</div>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                <div>
                  <div className="text-[9px] font-mono text-zinc-600 uppercase">Peak Kp</div>
                  <div className="text-sm font-mono font-bold text-orange-300">{stormForecast.peakKp?.toFixed(1)}</div>
                </div>
                <div>
                  <div className="text-[9px] font-mono text-zinc-600 uppercase">Shield drops to</div>
                  <div className="text-sm font-mono font-bold text-red-300">
                    {stormForecast.expectedR_mp?.toFixed(1)} <span className="text-[9px] text-zinc-500">Rₑ</span>
                  </div>
                </div>
              </div>
              <div className="mt-1.5 pt-1.5 border-t border-orange-500/15">
                <div className="text-[9px] font-mono text-zinc-600 uppercase mb-0.5">Impact in</div>
                <div className="text-[11px] font-mono text-orange-300">
                  {stormForecast.msUntilPeak > 0 ? (() => {
                    const h = Math.floor(stormForecast.msUntilPeak / 3_600_000);
                    const m = Math.floor((stormForecast.msUntilPeak % 3_600_000) / 60_000);
                    return h > 0 ? `~${h}h ${m}m` : `~${m} min`;
                  })() : 'Arriving now'}
                </div>
              </div>
            </div>
          )}

          {/* Solar wind */}
          <div>
            <div className="text-[10px] font-mono uppercase text-zinc-500 mb-1">Solar Wind</div>
            <div className="flex items-baseline gap-1">
              <span className="text-sm font-mono font-bold text-white">
                {data.solarWindSpeed?.toFixed(0) || '---'}
              </span>
              <span className="text-[10px] font-mono text-zinc-500">km/s</span>
            </div>
          </div>

          {/* Flares */}
          {data.solarFlares && data.solarFlares.length > 0 && (
            <div>
              <div className="text-[10px] font-mono uppercase text-zinc-500 mb-1.5">Recent Flares</div>
              <div className="space-y-1">
                {data.solarFlares.slice(0, 3).map((flare, i) => (
                  <div key={i} className="flex items-center justify-between">
                    <span className={`text-xs font-mono font-bold ${
                      flare.class?.startsWith('X') ? 'text-red-400' :
                      flare.class?.startsWith('M') ? 'text-orange-400' : 'text-yellow-400'
                    }`}>
                      {flare.class}
                    </span>
                    <span className="text-[10px] font-mono text-zinc-600">
                      {new Date(flare.peakTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}