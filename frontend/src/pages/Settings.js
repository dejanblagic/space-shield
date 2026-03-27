import React, { useState } from 'react';
import { useSettings } from '../context/SettingsContext';

const inputClass =
  'mt-1 block w-full rounded-md border border-zinc-300 bg-white px-3 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500 dark:border-white/[0.08] dark:bg-[#050505] dark:text-white dark:placeholder-zinc-600 dark:focus:border-accent dark:focus:ring-accent';

const Settings = () => {
  const { settings, updateSettings } = useSettings();
  const [form, setForm] = useState({
    solarWindSpeed: settings.solarWindSpeed,
    kIndex: settings.kIndex,
  });
  const [saved, setSaved] = useState(false);
  const [notifPermission, setNotifPermission] = useState(
    'Notification' in window ? Notification.permission : 'unsupported',
  );

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: parseFloat(value) || 0 }));
  };

  const handleSave = (e) => {
    e.preventDefault();
    updateSettings({ solarWindSpeed: form.solarWindSpeed, kIndex: form.kIndex });
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  const handleToggleNotifications = async () => {
    if (notifPermission === 'unsupported') return;

    if (settings.browserNotifications) {
      updateSettings({ browserNotifications: false });
      return;
    }

    if (notifPermission === 'denied') return;

    if (notifPermission !== 'granted') {
      const result = await Notification.requestPermission();
      setNotifPermission(result);
      if (result !== 'granted') return;
    }

    updateSettings({ browserNotifications: true });
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="mb-8 text-2xl font-bold uppercase tracking-wide text-zinc-900 dark:text-white">
        Settings
      </h1>

      {/* Alert Thresholds */}
      <div className="rounded-md border border-zinc-200 bg-white p-6 dark:border-white/[0.06] dark:bg-[#050505]">
        <h2 className="mb-1 text-sm font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
          Alert Thresholds
        </h2>
        <p className="mb-6 text-xs text-zinc-400 dark:text-zinc-600">
          Browser notifications will fire when these values are exceeded. Stored locally in this browser.
        </p>

        {saved && (
          <div className="mb-4 rounded border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-400">
            Settings saved.
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-5">
          <div>
            <label
              htmlFor="solarWindSpeed"
              className="block text-[10px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500"
            >
              Solar Wind Speed (km/s)
            </label>
            <input
              type="number"
              id="solarWindSpeed"
              name="solarWindSpeed"
              value={form.solarWindSpeed}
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
            <label
              htmlFor="kIndex"
              className="block text-[10px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500"
            >
              K-Index Threshold
            </label>
            <input
              type="number"
              id="kIndex"
              name="kIndex"
              value={form.kIndex}
              onChange={handleChange}
              min="0"
              max="9"
              step="0.5"
              className={inputClass}
            />
            <p className="mt-1 text-[10px] text-zinc-400 dark:text-zinc-600">
              Alert when K-index meets or exceeds this value (0–9 scale)
            </p>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="rounded-md bg-cyan-600 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:ring-offset-2 focus:ring-offset-white transition-colors dark:bg-accent dark:text-black dark:hover:bg-accent-light dark:focus:ring-accent dark:focus:ring-offset-black"
            >
              Save Thresholds
            </button>
          </div>
        </form>
      </div>

      {/* Browser Notifications */}
      <div className="mt-4 rounded-md border border-zinc-200 bg-white p-6 dark:border-white/[0.06] dark:bg-[#050505]">
        <h2 className="mb-1 text-sm font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
          Browser Notifications
        </h2>
        <p className="mb-5 text-xs text-zinc-400 dark:text-zinc-600">
          Receive a browser notification when space weather conditions exceed your thresholds.
        </p>

        {notifPermission === 'unsupported' && (
          <p className="text-xs text-zinc-400 dark:text-zinc-600">
            Browser notifications are not supported in this browser.
          </p>
        )}

        {notifPermission === 'denied' && (
          <p className="text-xs text-red-600 dark:text-red-400">
            Notification permission was denied. To enable, change the permission in your browser settings for this site.
          </p>
        )}

        {notifPermission !== 'unsupported' && notifPermission !== 'denied' && (
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                {settings.browserNotifications ? 'Enabled' : 'Disabled'}
              </p>
              {notifPermission === 'default' && !settings.browserNotifications && (
                <p className="mt-0.5 text-[10px] text-zinc-400 dark:text-zinc-600">
                  Your browser will ask for permission when you enable this.
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={handleToggleNotifications}
              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 dark:focus-visible:ring-accent ${
                settings.browserNotifications
                  ? 'bg-cyan-600 dark:bg-accent'
                  : 'bg-zinc-200 dark:bg-white/[0.1]'
              }`}
              role="switch"
              aria-checked={settings.browserNotifications}
            >
              <span
                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition duration-200 ${
                  settings.browserNotifications ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default Settings;
