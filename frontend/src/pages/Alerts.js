import React, { useState, useEffect } from 'react';
import axios from 'axios';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';

const SEVERITY_STYLES = {
  Danger: 'border-l-red-500 bg-red-50 dark:bg-red-500/5',
  Caution: 'border-l-yellow-500 bg-yellow-50 dark:bg-yellow-500/5',
};

const BADGE_STYLES = {
  Danger: 'border-red-300 bg-red-100 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400',
  Caution: 'border-yellow-300 bg-yellow-100 text-yellow-700 dark:border-yellow-500/30 dark:bg-yellow-500/10 dark:text-yellow-400',
};

const Alerts = () => {
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchAlerts();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  const fetchAlerts = async () => {
    try {
      setLoading(true);
      const response = await axios.get(`${API_BASE_URL}/alerts?page=${page}&limit=50`);
      setAlerts(response.data.alerts);
      setTotalPages(response.data.pagination.pages);
      setError('');
    } catch (err) {
      console.error('Error fetching alerts:', err);
      setError('Failed to load alerts');
    } finally {
      setLoading(false);
    }
  };

  const handleAcknowledge = async (alertId) => {
    try {
      await axios.put(`${API_BASE_URL}/alerts/${alertId}/acknowledge`, {});
      fetchAlerts();
    } catch (err) {
      console.error('Error acknowledging alert:', err);
      setError('Failed to acknowledge alert');
    }
  };

  const paginationBtn =
    'rounded px-3 py-1.5 text-xs font-medium uppercase tracking-wider text-zinc-500 border border-zinc-200 hover:text-zinc-900 hover:border-zinc-400 disabled:opacity-30 disabled:cursor-not-allowed transition-colors dark:text-zinc-400 dark:border-white/[0.08] dark:hover:text-white dark:hover:border-white/[0.15]';

  if (loading && alerts.length === 0) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-zinc-400 text-xs font-mono uppercase tracking-wider dark:text-zinc-500">Loading...</div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="mb-8 text-2xl font-bold uppercase tracking-wide text-zinc-900 dark:text-white">Alerts</h1>

      {error && (
        <div className="mb-4 rounded border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400">
          {error}
        </div>
      )}

      {alerts.length === 0 ? (
        <div className="rounded border border-cyan-300 bg-cyan-50 px-4 py-3 text-xs text-cyan-700 dark:border-cyan-500/20 dark:bg-cyan-500/5 dark:text-cyan-400">
          No alerts yet. Alerts are logged when space weather conditions exceed thresholds.
        </div>
      ) : (
        <>
          <div className="space-y-3">
            {alerts.map((alert) => {
              const sevStyle =
                SEVERITY_STYLES[alert.severity] ||
                'border-l-zinc-400 bg-zinc-50 dark:border-l-zinc-500 dark:bg-white/[0.02]';
              const badgeStyle =
                BADGE_STYLES[alert.severity] ||
                'border-zinc-300 bg-zinc-100 text-zinc-600 dark:border-zinc-500/30 dark:bg-zinc-500/10 dark:text-zinc-400';

              return (
                <div
                  key={alert._id}
                  className={`rounded-md border border-zinc-200 border-l-2 p-5 dark:border-white/[0.06] ${sevStyle}`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${badgeStyle}`}
                        >
                          {alert.severity}
                        </span>
                        <span className="text-[10px] font-mono text-zinc-400 dark:text-zinc-600">
                          {new Date(alert.timestamp).toLocaleString()}
                        </span>
                        {alert.acknowledged && (
                          <span className="text-[10px] text-cyan-600 font-mono dark:text-accent">ack</span>
                        )}
                      </div>
                      <p className="text-sm text-zinc-700 dark:text-zinc-300">{alert.message}</p>
                      {alert.spaceWeatherDataId && (
                        <div className="mt-2 flex gap-4 text-[10px] font-mono text-zinc-400 uppercase tracking-wider dark:text-zinc-600">
                          <span>Status: {alert.spaceWeatherDataId.riskStatus}</span>
                          {alert.spaceWeatherDataId.solarWindSpeed && (
                            <span>Wind: {alert.spaceWeatherDataId.solarWindSpeed.toFixed(0)} km/s</span>
                          )}
                          {alert.spaceWeatherDataId.kIndex !== undefined && (
                            <span>K: {alert.spaceWeatherDataId.kIndex.toFixed(1)}</span>
                          )}
                        </div>
                      )}
                    </div>
                    {!alert.acknowledged && (
                      <button
                        onClick={() => handleAcknowledge(alert._id)}
                        className="ml-4 shrink-0 rounded px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white bg-cyan-600 hover:bg-cyan-500 transition-colors dark:text-black dark:bg-accent dark:hover:bg-accent-light"
                      >
                        Acknowledge
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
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

export default Alerts;
