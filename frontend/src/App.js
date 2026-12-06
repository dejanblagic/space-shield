import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import Navbar from './components/Navbar';

const Observations = lazy(() => import('./pages/Dashboard'));
const Globe = lazy(() => import('./pages/Globe'));
const History = lazy(() => import('./pages/History'));

const PageFallback = () => (
  <div className="flex min-h-screen items-center justify-center">
    <div className="text-zinc-400 text-xs font-mono uppercase tracking-wider dark:text-zinc-500">Loading...</div>
  </div>
);

function App() {
  return (
    <ThemeProvider>
      <Router>
        <div className="min-h-screen bg-white text-zinc-900 transition-colors dark:bg-black dark:text-zinc-200">
          <Navbar />
          <Suspense fallback={<PageFallback />}>
            <Routes>
              <Route path="/" element={<Globe />} />
              <Route path="/observations" element={<Observations />} />
              <Route path="/dashboard" element={<Navigate to="/observations" replace />} />
              <Route path="/globe" element={<Navigate to="/" replace />} />
              <Route path="/history" element={<History />} />
            </Routes>
          </Suspense>
        </div>
      </Router>
    </ThemeProvider>
  );
}

export default App;