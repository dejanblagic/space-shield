import React from 'react';

export default function TickerItem({ label, value, unit, change }) {
  const changeColors = {
    up: 'text-red-400',
    down: 'text-emerald-400',
    neutral: 'text-zinc-300',
  };
  const arrows = { up: '\u25B2', down: '\u25BC', neutral: '' };

  return (
    <div className="flex items-center gap-2 shrink-0">
      <span className="text-[10px] font-mono font-bold text-white/70 uppercase">{label}</span>
      <span className="text-xs font-mono font-bold text-white">
        {value}
        {unit && <span className="text-white/50 ml-0.5 text-[10px]">{unit}</span>}
      </span>
      {arrows[change] && (
        <span className={`text-[9px] ${changeColors[change]}`}>{arrows[change]}</span>
      )}
    </div>
  );
}