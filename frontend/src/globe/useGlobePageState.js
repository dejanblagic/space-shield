import { useState, useEffect, useMemo, useCallback } from 'react';
import axios from 'axios';
import { magnetopauseStandoff } from '../components/MagnetosphereFieldLines';
import { API_BASE_URL } from '../config';

export function useGlobePageState() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [liveTime, setLiveTime] = useState('');
  const [viewMode, setViewMode] = useState('curtains');
  const [showMagnetosphere, setShowMagnetosphere] = useState(false);
  const [stormForecast, setStormForecast] = useState(null);

  const fetchData = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE_URL}/dashboard/current`);
      setData(res.data.data);
      setError('');
    } catch (err) {
      console.error('Globe data fetch error:', err);
      setError('Failed to load space weather data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 60000);
    return () => clearInterval(interval);
  }, [fetchData]);

  const fetchStormForecast = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE_URL}/dashboard/kp-forecast`);
      setStormForecast(res.data.stormForecast || null);
    } catch (err) {
      console.warn('Storm forecast fetch error:', err.message);
    }
  }, []);

  useEffect(() => {
    fetchStormForecast();
    const interval = setInterval(fetchStormForecast, 10 * 60 * 1000);
    return () => clearInterval(interval);
  }, [fetchStormForecast]);

  useEffect(() => {
    const tick = () => {
      const now = new Date();
      setLiveTime(
        now.toLocaleString('en-US', {
          timeZone: 'UTC',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        }) + ' UTC'
      );
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);

  const magnetopauseDistance = useMemo(() => {
    if (!data) return null;
    return magnetopauseStandoff(data.solarWindDensity || 5, data.solarWindSpeed || 400);
  }, [data]);

  return {
    data,
    loading,
    error,
    liveTime,
    viewMode,
    setViewMode,
    showMagnetosphere,
    setShowMagnetosphere,
    stormForecast,
    magnetopauseDistance,
  };
}