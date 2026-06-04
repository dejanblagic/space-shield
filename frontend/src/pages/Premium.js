import React from 'react';
import { Link } from 'react-router-dom';

const FEATURES = [
  'All SUVI EUV channels (94, 131, 171, 195, 284, 304 \u00C5)',
  'SDO/AIA & HMI live imagery',
  'GONG synoptic maps & JSOC far-side composite',
  'LASCO C2/C3 & CCOR-1 coronagraphs',
  'OVATION auroral forecasts',
  'Advanced GOES X-ray & proton flux monitoring',
  'Full solar wind & Kp-index history',
  'Real-time alerts & push notifications',
  'Customizable alert thresholds',
  '3D Sun detail view',
];

const Premium = () => {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="text-center mb-12">
        <h1 className="text-3xl font-bold uppercase tracking-wide text-zinc-900 dark:text-white mb-4">
          Upgrade to Premium
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-lg mx-auto">
          Get the full Sunshell experience with comprehensive solar monitoring, real-time alerts, and advanced analytics tools.
        </p>
      </div>

      <div className="rounded-lg border border-zinc-200 bg-white p-8 dark:border-white/[0.06] dark:bg-[#050505]">
        <div className="text-center mb-8">
          <h2 className="text-xs font-bold uppercase tracking-wider text-cyan-600 dark:text-accent mb-3">
            Premium
          </h2>
          <div className="flex items-baseline justify-center gap-1">
            <span className="text-5xl font-mono font-bold text-zinc-900 dark:text-white">$9.99</span>
            <span className="text-sm text-zinc-500 dark:text-zinc-400">/month</span>
          </div>
        </div>

        <ul className="space-y-3 mb-8">
          {FEATURES.map((feature) => (
            <li key={feature} className="flex items-start gap-3">
              <svg
                className="h-4 w-4 mt-0.5 shrink-0 text-cyan-600 dark:text-accent"
                viewBox="0 0 20 20"
                fill="currentColor"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 011.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z"
                  clipRule="evenodd"
                />
              </svg>
              <span className="text-sm text-zinc-700 dark:text-zinc-300">{feature}</span>
            </li>
          ))}
        </ul>

        <button
          type="button"
          className="w-full rounded-md bg-cyan-600 px-4 py-3 text-sm font-bold uppercase tracking-wider text-white hover:bg-cyan-500 transition-colors dark:bg-accent dark:hover:bg-accent-light"
        >
          Subscribe
        </button>
      </div>

      <div className="mt-8 text-center">
        <Link
          to="/"
          className="text-xs text-zinc-400 hover:text-zinc-600 dark:text-zinc-500 dark:hover:text-zinc-300 transition-colors uppercase tracking-wider"
        >
          Back to Globe
        </Link>
      </div>
    </div>
  );
};

export default Premium;
