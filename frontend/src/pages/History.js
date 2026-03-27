import React, { useState, useEffect } from 'react';
import axios from 'axios';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';

const RISK_BADGE = {
  Danger: 'border-red-300 bg-red-100 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400',
  Caution: 'border-yellow-300 bg-yellow-100 text-yellow-700 dark:border-yellow-500/30 dark:bg-yellow-500/10 dark:text-yellow-400',
  Safe: 'border-emerald-300 bg-emerald-100 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-400',
};

const History = () => {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchHistory();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  const fetchHistory = async () => {
    try {
      setLoading(true);
      const response = await axios.get(`${API_BASE_URL}/history?page=${page}&limit=50`);
      setHistory(response.data.history);
      setTotalPages(response.data.pagination.pages);
      setError('');
    } catch (err) {
      console.error('Error fetching history:', err);
      setError('Failed to load history');
    } finally {
      setLoading(false);
    }
  };

  const paginationBtn =
    'rounded px-3 py-1.5 text-xs font-medium uppercase tracking-wider text-zinc-500 border border-zinc-200 hover:text-zinc-900 hover:border-zinc-400 disabled:opacity-30 disabled:cursor-not-allowed transition-colors dark:text-zinc-400 dark:border-white/[0.08] dark:hover:text-white dark:hover:border-white/[0.15]';

  if (loading && history.length === 0) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-zinc-400 text-xs font-mono uppercase tracking-wider dark:text-zinc-500">Loading...</div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="mb-8 text-2xl font-bold uppercase tracking-wide text-zinc-900 dark:text-white">
        Event Log
      </h1>

      {error && (
        <div className="mb-4 rounded border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400">
          {error}
        </div>
      )}

      {history.length === 0 ? (
        <div className="rounded border border-cyan-300 bg-cyan-50 px-4 py-3 text-xs text-cyan-700 dark:border-cyan-500/20 dark:bg-cyan-500/5 dark:text-cyan-400">
          No historical data available yet.
        </div>
      ) : (
        <>
          <div className="rounded-md border border-zinc-200 bg-white overflow-hidden dark:border-white/[0.06] dark:bg-[#050505]">
            <div className="divide-y divide-zinc-100 dark:divide-white/[0.04]">
              {history.map((item) => {
                const badgeStyle = RISK_BADGE[item.riskStatus] || RISK_BADGE.Safe;

                return (
                  <div
                    key={item._id}
                    className="px-5 py-4 hover:bg-zinc-50 dark:hover:bg-white/[0.02] transition-colors"
                  >
                    <div className="flex items-center gap-3 mb-2">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${badgeStyle}`}
                      >
                        {item.riskStatus}
                      </span>
                      <span className="text-[10px] font-mono text-zinc-400 dark:text-zinc-600">
                        {new Date(item.timestamp).toLocaleString()}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-x-6 gap-y-1 md:grid-cols-4">
                      {[
                        { label: 'Solar Wind', value: `${item.solarWindSpeed.toFixed(0)} km/s` },
                        { label: 'K-Index', value: item.kIndex.toFixed(1) },
                        { label: 'Atm. Drag', value: item.atmosphericDrag.toFixed(2) },
                        { label: 'Flares', value: item.solarFlares?.length || 0 },
                      ].map((d) => (
                        <div key={d.label} className="flex items-baseline gap-2">
                          <span className="text-[10px] uppercase tracking-wider text-zinc-400 dark:text-zinc-600">
                            {d.label}
                          </span>
                          <span className="text-sm font-mono font-medium text-zinc-700 dark:text-zinc-300">
                            {d.value}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {totalPages > 1 && (
            <div className="mt-6 flex items-center justify-between">
              <button
                onClick={() => setPage(Math.max(1, page - 1))}
                disabled={page === 1}
                className={paginationBtn}
              >
                Previous
              </button>
              <span className="text-xs font-mono text-zinc-400 dark:text-zinc-500">
                {page} / {totalPages}
              </span>
              <button
                onClick={() => setPage(Math.min(totalPages, page + 1))}
                disabled={page === totalPages}
                className={paginationBtn}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default History;
