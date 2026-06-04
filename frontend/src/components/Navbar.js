import React from 'react';
import { Link } from 'react-router-dom';
import ThemeToggle from './ThemeToggle';

const NAV_LINKS = [
  { to: '/', label: 'Globe' },
  { to: '/observations', label: 'Observations' },
];

const Navbar = () => {
  return (
    <nav className="border-b border-zinc-200 bg-white/80 backdrop-blur-xl sticky top-0 z-50 dark:border-white/[0.06] dark:bg-black/80">
      <div className="mx-auto px-6">
        <div className="flex justify-between h-14">
          <div className="flex items-center">
            <Link
              to="/"
              className="text-sm font-bold uppercase tracking-[0.25em] text-zinc-900 mr-10 dark:text-white"
            >
              Sunshell
            </Link>
            <div className="hidden sm:flex sm:space-x-1">
              {NAV_LINKS.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="px-3 py-1.5 rounded text-xs font-medium uppercase tracking-wider text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors dark:hover:text-white dark:hover:bg-white/[0.04]"
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Link
              to="/premium"
              className="rounded px-3 py-1.5 text-xs font-bold uppercase tracking-wider bg-cyan-600 text-white hover:bg-cyan-500 transition-colors dark:bg-accent dark:hover:bg-accent-light"
            >
              Go Premium
            </Link>
            <Link
              to="/enterprise"
              className="rounded px-3 py-1.5 text-xs font-medium uppercase tracking-wider text-zinc-500 border border-zinc-200 hover:text-zinc-900 hover:border-zinc-400 transition-colors dark:border-white/[0.08] dark:text-zinc-400 dark:hover:text-white dark:hover:border-white/[0.2]"
            >
              Enterprise
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </div>
    </nav>
  );
};

export default Navbar;
