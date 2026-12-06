import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';

const STORAGE_KEY = 'space-shield-theme';

/** @typedef {'light' | 'dark'} ThemeMode */

const ThemeContext = createContext(null);

function readStoredMode() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === 'light' || raw === 'dark') return raw;
  } catch {
    /* ignore */
  }
  return 'dark';
}

function writeStoredMode(mode) {
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    /* ignore */
  }
}

export function ThemeProvider({ children }) {
  const [themeMode, setThemeModeState] = useState(() => readStoredMode());

  const setThemeMode = useCallback((mode) => {
    setThemeModeState(mode);
    writeStoredMode(mode);
  }, []);

  const resolvedTheme = themeMode;

  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', resolvedTheme === 'dark');
  }, [resolvedTheme]);

  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) return;
    meta.setAttribute(
      'content',
      resolvedTheme === 'dark' ? '#000000' : '#f9fafb',
    );
  }, [resolvedTheme]);

  const value = useMemo(
    () => ({
      themeMode,
      resolvedTheme,
      setThemeMode,
    }),
    [themeMode, resolvedTheme, setThemeMode],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
}

/** Recharts SVG props — Tailwind does not apply inside chart SVG. */
export function useChartTheme() {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';
  return useMemo(
    () => ({
      grid: isDark ? 'rgba(255,255,255,0.06)' : '#e5e7eb',
      axisStroke: isDark ? 'rgba(255,255,255,0.12)' : '#9ca3af',
      tickFill: isDark ? '#71717a' : '#4b5563',
      tooltipBg: isDark ? '#0a0a0a' : '#ffffff',
      tooltipBorder: isDark ? 'rgba(255,255,255,0.1)' : '#e5e7eb',
      tooltipLabel: isDark ? '#e4e4e7' : '#111827',
      tooltipItem: isDark ? '#a1a1aa' : '#374151',
      legend: isDark ? '#71717a' : '#6b7280',
    }),
    [isDark],
  );
}