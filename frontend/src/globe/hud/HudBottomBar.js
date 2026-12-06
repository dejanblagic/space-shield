import React, { useMemo } from 'react';

export default function HudBottomBar({ data }) {
  const reports = useMemo(() => {
    const items = [];
    if (!data) return items;

    if (data.riskStatus === 'Danger') {
      items.push('GEOMAGNETIC STORM WARNING: Kp index indicates severe storm conditions');
    }
    if (data.solarWindSpeed > 600) {
      items.push(`HIGH SPEED SOLAR WIND: ${data.solarWindSpeed.toFixed(0)} km/s — elevated atmospheric drag expected`);
    }
    if (data.solarFlares?.some(f => f.class?.startsWith('X'))) {
      items.push('X-CLASS FLARE DETECTED: Possible radiation storm and radio blackout');
    }
    if (data.solarFlares?.some(f => f.class?.startsWith('M'))) {
      items.push('M-CLASS FLARE ACTIVITY: Minor radio blackouts possible at high latitudes');
    }
    if (data.kIndex >= 5) {
      items.push(`AURORA ALERT: Geomagnetic activity (Kp=${data.kIndex.toFixed(1)}) may produce visible aurora at mid-latitudes`);
    }
    if (items.length === 0) {
      items.push('NOMINAL CONDITIONS: No significant space weather events detected');
    }
    return items;
  }, [data]);

  return (
    <div className="absolute bottom-0 left-0 right-0 z-10 pointer-events-none">
      <div className="flex items-center px-4 py-2.5 bg-black/60 backdrop-blur-md border-t border-white/[0.07] overflow-hidden">
        <div className="flex items-center gap-3 shrink-0 mr-4">
          <div className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider ${
            data?.riskStatus === 'Danger' ? 'bg-red-500/20 text-red-400 border border-red-500/30' :
            data?.riskStatus === 'Caution' ? 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30' :
            'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
          }`}>
            {data?.riskStatus === 'Danger' ? 'Critical' : data?.riskStatus === 'Caution' ? 'Advisory' : 'Clear'}
          </div>
        </div>
        <div className="overflow-hidden whitespace-nowrap flex-1">
          {/* Duplicate messages for seamless loop */}
          <div className="inline-block animate-marquee">
            {[...reports, ...reports].map((msg, i) => (
              <span key={i} className="text-[11px] font-mono text-zinc-300 mr-12">
                <span className={`font-bold mr-2 ${
                  data?.riskStatus === 'Danger' ? 'text-red-400' :
                  data?.riskStatus === 'Caution' ? 'text-yellow-400' : 'text-emerald-400'
                }`}>
                  {data?.riskStatus === 'Danger' ? 'CRITICAL' : data?.riskStatus === 'Caution' ? 'ADVISORY' : 'INFO'}
                </span>
                {msg}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}