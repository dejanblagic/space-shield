import React from 'react';
import { Link } from 'react-router-dom';

const PLANS = [
  {
    name: 'For Scientists',
    description:
      'Built for space climate researchers and scientists who need deep access to solar and geomagnetic data for analysis, modeling, and prediction.',
    features: [
      'Everything in Premium',
      'API access to raw GOES/SWPC data',
      'Historical dataset downloads',
      'Custom alert rules engine',
      'Priority data refresh rates',
      'Dedicated support',
    ],
  },
  {
    name: 'For Business',
    description:
      'Designed for satellite operators, aviation companies, power grid managers, and telecom providers who depend on space weather intelligence.',
    features: [
      'Everything in Premium',
      'Team dashboards & role-based access',
      'Webhook & Slack/Teams integrations',
      'SLA-backed uptime guarantees',
      'Custom reporting & analytics',
      'Dedicated account manager',
    ],
  },
];

const Enterprise = () => {
  return (
    <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="text-center mb-12">
        <h1 className="text-3xl font-bold uppercase tracking-wide text-zinc-900 dark:text-white mb-4">
          Enterprise Plans
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-lg mx-auto">
          Enterprise-grade space weather intelligence for research institutions and mission-critical operations.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {PLANS.map((plan) => (
          <div
            key={plan.name}
            className="rounded-lg border border-zinc-200 bg-white p-8 dark:border-white/[0.06] dark:bg-[#050505] flex flex-col"
          >
            <h2 className="text-xs font-bold uppercase tracking-wider text-cyan-600 dark:text-accent mb-3">
              {plan.name}
            </h2>
            <div className="flex items-baseline gap-1 mb-4">
              <span className="text-4xl font-mono font-bold text-zinc-900 dark:text-white">Custom</span>
            </div>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-6">
              {plan.description}
            </p>

            <ul className="space-y-3 mb-8 flex-1">
              {plan.features.map((feature) => (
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
              className="w-full rounded-md border border-zinc-200 px-4 py-3 text-sm font-bold uppercase tracking-wider text-zinc-700 hover:border-zinc-400 hover:text-zinc-900 transition-colors dark:border-white/[0.08] dark:text-zinc-300 dark:hover:border-white/[0.2] dark:hover:text-white"
            >
              Book a Demo
            </button>
          </div>
        ))}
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

export default Enterprise;
