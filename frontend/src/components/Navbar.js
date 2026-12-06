import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import ThemeToggle from './ThemeToggle';

const NAV_LINKS = [
  { to: '/', label: 'Globe' },
  { to: '/observations', label: 'Observations' },
  { to: '/history', label: 'History' },
];

const linkClass =
  'px-3 py-1.5 rounded text-xs font-medium uppercase tracking-wider text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 transition-colors dark:text-zinc-400 dark:hover:text-white dark:hover:bg-white/[0.05]';

const Navbar = () => {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <nav className="border-b border-zinc-200 bg-white/80 backdrop-blur-xl sticky top-0 z-50 dark:border-white/[0.06] dark:bg-black/80">
      <div className="mx-auto px-6">
        <div className="flex justify-between h-14">
          <div className="flex items-center gap-4">
            <Link
              to="/"
              className="text-sm font-bold uppercase tracking-[0.25em] text-zinc-900 dark:text-white"
              onClick={() => setMenuOpen(false)}
            >
              Space Shield
            </Link>
            <div className="hidden sm:flex sm:space-x-1">
              {NAV_LINKS.map((item) => (
                <Link key={item.to} to={item.to} className={linkClass}>
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="sm:hidden rounded p-2 text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
              aria-expanded={menuOpen}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              onClick={() => setMenuOpen((o) => !o)}
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                {menuOpen ? (
                  <path d="M6 6l12 12M18 6 6 18" />
                ) : (
                  <path d="M4 7h16M4 12h16M4 17h16" />
                )}
              </svg>
            </button>
            <ThemeToggle />
          </div>
        </div>

        {menuOpen && (
          <div className="sm:hidden border-t border-zinc-200 dark:border-white/[0.06] py-2 flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={linkClass}
                onClick={() => setMenuOpen(false)}
              >
                {item.label}
              </Link>
            ))}
          </div>
        )}
      </div>
    </nav>
  );
};

export default Navbar;