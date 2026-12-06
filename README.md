# Sunshell (Space Shield)

Open-source space weather dashboard: 3D Earth globe with aurora and magnetosphere, NOAA live imagery, GOES flux charts, and historical event log.

## Features

- 3D globe (React Three Fiber): OVATION aurora, solar wind, magnetopause
- Observations: SUVI, SDO, GONG, coronagraphs, Kp / solar wind charts
- History: stored NOAA-derived metrics in MongoDB
- Backend proxies for NOAA, SDO, JSOC, GONG (CORS-friendly)

## Tech stack

- **Frontend:** React 18, Tailwind, Recharts, Three.js
- **Backend:** Node.js / Express 5, MongoDB
- **Data:** NOAA SWPC (public APIs)

## Quick start

### Backend

```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

### Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm start
```

See [ENV_SETUP.md](ENV_SETUP.md) for variables (`MONGODB_URI`, `REACT_APP_API_URL`, `SYNC_SECRET`, `CORS_ORIGINS`).

## Production notes

- Set `SYNC_SECRET` and `CRON_SECRET` (Vercel Cron hits `GET /api/dashboard/sync` every 15 minutes — see `backend/vercel.json`).
- Auth API is **off** unless `ENABLE_AUTH=true`.
- Configure `CORS_ORIGINS` and `REACT_APP_API_URL` for your deployed URLs.

## API (summary)

| Area | Routes |
|------|--------|
| Health | `GET /api/health` |
| Dashboard | `GET /api/dashboard/current`, `/recent`, GOES, image proxies |
| Sync | `GET\|POST /api/dashboard/sync` (Bearer secret in production) |
| History | `GET /api/history`, `/history/stats` |

## License

ISC