import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { SettingsProvider } from './context/SettingsContext';
import { ThemeProvider } from './context/ThemeContext';
import Navbar from './components/Navbar';

const Observations = lazy(() => import('./pages/Dashboard'));
const Globe = lazy(() => import('./pages/Globe'));
const Premium = lazy(() => import('./pages/Premium'));
const Enterprise = lazy(() => import('./pages/Enterprise'));

const PageFallback = () => (
  <div className="flex min-h-screen items-center justify-center">
    <div className="text-zinc-400 text-xs font-mono uppercase tracking-wider dark:text-zinc-500">Loading...</div>
  </div>
);

function App() {
  return (
    <ThemeProvider>
      <SettingsProvider>
        <Router>
          <div className="min-h-screen bg-white text-zinc-900 transition-colors dark:bg-black dark:text-zinc-200">
            <Navbar />
            <Suspense fallback={<PageFallback />}>
              <Routes>
                <Route path="/" element={<Globe />} />
                <Route path="/observations" element={<Observations />} />
                <Route path="/globe" element={<Navigate to="/" replace />} />
                <Route path="/premium" element={<Premium />} />
                <Route path="/enterprise" element={<Enterprise />} />
              </Routes>
            </Suspense>
          </div>
        </Router>
      </SettingsProvider>
    </ThemeProvider>
  );
}

export default App;
