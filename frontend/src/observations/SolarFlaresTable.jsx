import React from 'react';

const card =
  'rounded-md border border-zinc-200 bg-white p-5 dark:border-white/[0.06] dark:bg-[#050505]';

export default function SolarFlaresTable({ flares }) {
  if (!flares?.length) return null;

  return (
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
            {flares.map((flare) => (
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
  );
}