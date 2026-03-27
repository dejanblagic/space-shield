import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';

const inputClass =
  'mt-1 block w-full rounded-md border border-zinc-300 bg-white px-3 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500 dark:border-white/[0.08] dark:bg-[#050505] dark:text-white dark:placeholder-zinc-600 dark:focus:border-accent dark:focus:ring-accent';

const Profile = () => {
  const { user, token } = useAuth();
  const [formData, setFormData] = useState({
    companyName: '',
    satelliteName: '',
    alertThresholds: {
      solarWindSpeed: 500,
      kIndex: 5,
      enableEmailAlerts: true,
    },
  });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (user) {
      setFormData({
        companyName: user.companyName || '',
        satelliteName: user.satelliteName || '',
        alertThresholds: user.alertThresholds || {
          solarWindSpeed: 500,
          kIndex: 5,
          enableEmailAlerts: true,
        },
      });
    }
  }, [user]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    if (name.startsWith('alertThresholds.')) {
      const key = name.split('.')[1];
      setFormData({
        ...formData,
        alertThresholds: {
          ...formData.alertThresholds,
          [key]: type === 'checkbox' ? checked : parseFloat(value) || 0,
        },
      });
    } else {
      setFormData({
        ...formData,
        [name]: value,
      });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');

    try {
      await axios.put(
        `${API_BASE_URL}/auth/me`,
        formData,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setMessage('Profile updated successfully!');
      setTimeout(() => setMessage(''), 3000);
    } catch (error) {
      setMessage('Failed to update profile. Please try again.');
      console.error('Error updating profile:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="mb-8 text-2xl font-bold uppercase tracking-wide text-zinc-900 dark:text-white">
        Profile
      </h1>

      {message && (
        <div
          className={`mb-4 rounded px-4 py-3 text-xs ${
            message.includes('successfully')
              ? 'border border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-400'
              : 'border border-red-300 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400'
          }`}
        >
          {message}
        </div>
      )}

      <div className="rounded-md border border-zinc-200 bg-white p-6 dark:border-white/[0.06] dark:bg-[#050505]">
        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label htmlFor="email" className="block text-[10px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
              Email
            </label>
            <input
              type="email"
              id="email"
              value={user?.email || ''}
              disabled
              className="mt-1 block w-full rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-sm text-zinc-400 dark:border-white/[0.04] dark:bg-black dark:text-zinc-600"
            />
            <p className="mt-1 text-[10px] text-zinc-400 dark:text-zinc-600">Cannot be changed</p>
          </div>

          <div>
            <label htmlFor="companyName" className="block text-[10px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
              Company
            </label>
            <input
              type="text"
              id="companyName"
              name="companyName"
              value={formData.companyName}
              onChange={handleChange}
              required
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="satelliteName" className="block text-[10px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
              Satellite
            </label>
            <input
              type="text"
              id="satelliteName"
              name="satelliteName"
              value={formData.satelliteName}
              onChange={handleChange}
              className={inputClass}
            />
          </div>

          <div className="border-t border-zinc-200 dark:border-white/[0.06] pt-6">
            <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
              Alert Thresholds
            </h3>

            <div className="space-y-4">
              <div>
                <label htmlFor="solarWindSpeed" className="block text-[10px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                  Solar Wind Speed (km/s)
                </label>
                <input
                  type="number"
                  id="solarWindSpeed"
                  name="alertThresholds.solarWindSpeed"
                  value={formData.alertThresholds.solarWindSpeed}
                  onChange={handleChange}
                  min="0"
                  step="10"
                  className={inputClass}
                />
                <p className="mt-1 text-[10px] text-zinc-400 dark:text-zinc-600">
                  Alert when solar wind speed exceeds this value
                </p>
              </div>

              <div>
                <label htmlFor="kIndex" className="block text-[10px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                  K-Index Threshold
                </label>
                <input
                  type="number"
                  id="kIndex"
                  name="alertThresholds.kIndex"
                  value={formData.alertThresholds.kIndex}
                  onChange={handleChange}
                  min="0"
                  max="9"
                  step="0.5"
                  className={inputClass}
                />
                <p className="mt-1 text-[10px] text-zinc-400 dark:text-zinc-600">
                  Alert when K-index meets or exceeds this value (0-9 scale)
                </p>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="enableEmailAlerts"
                  name="alertThresholds.enableEmailAlerts"
                  checked={formData.alertThresholds.enableEmailAlerts}
                  onChange={handleChange}
                  className="h-3.5 w-3.5 rounded border-zinc-300 bg-white text-cyan-600 focus:ring-cyan-500 focus:ring-offset-0 dark:border-white/[0.15] dark:bg-[#050505] dark:text-accent dark:focus:ring-accent"
                />
                <label htmlFor="enableEmailAlerts" className="text-xs text-zinc-700 dark:text-zinc-300">
                  Enable email alerts
                </label>
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={loading}
              className="rounded-md bg-cyan-600 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:ring-offset-2 focus:ring-offset-white disabled:opacity-50 transition-colors dark:bg-accent dark:text-black dark:hover:bg-accent-light dark:focus:ring-accent dark:focus:ring-offset-black"
            >
              {loading ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default Profile;
