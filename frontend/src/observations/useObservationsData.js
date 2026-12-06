import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../config';

export function useObservationsData() {
  const [currentData, setCurrentData] = useState(null);
  const [recentData, setRecentData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [goesXray, setGoesXray] = useState([]);
  const [goesProton, setGoesProton] = useState([]);
  const [goesLoading, setGoesLoading] = useState(true);

  const fetchGoesData = useCallback(async () => {
    setGoesLoading(true);
    try {
      const [xrayRes, protonRes] = await Promise.all([
        axios.get(`${API_BASE_URL}/dashboard/goes-xray?window=6h`),
        axios.get(`${API_BASE_URL}/dashboard/goes-protons?window=6h`),
      ]);
      setGoesXray(xrayRes.data.data || []);
      setGoesProton(protonRes.data.data || []);
    } catch (err) {
      console.error('GOES flux fetch error:', err);
    } finally {
      setGoesLoading(false);
    }
  }, []);

  const fetchDashboardData = useCallback(async () => {
    try {
      const [currentRes, recentRes] = await Promise.all([
        axios.get(`${API_BASE_URL}/dashboard/current`),
        axios.get(`${API_BASE_URL}/dashboard/recent?hours=24`),
      ]);
      setCurrentData(currentRes.data.data);
      setRecentData(recentRes.data.data || []);
      setError('');
    } catch (err) {
      console.error('Error fetching observations data:', err);
      setError('Failed to load observations data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
    const interval = setInterval(fetchDashboardData, 60000);
    return () => clearInterval(interval);
  }, [fetchDashboardData]);

  useEffect(() => {
    fetchGoesData();
    const interval = setInterval(fetchGoesData, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [fetchGoesData]);

  return {
    currentData,
    recentData,
    loading,
    error,
    goesXray,
    goesProton,
    goesLoading,
  };
}