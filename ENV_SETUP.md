# Environment Variables Setup

## Backend (`backend/.env`)

```env
# MongoDB
MONGODB_URI=mongodb://localhost:27017/space-weather

# Server
PORT=5001
NODE_ENV=development

# CORS (production: your frontend URL)
CORS_ORIGINS=http://localhost:3000,http://localhost:3001

# Data sync — required in production
SYNC_SECRET=your-long-random-secret
# On Vercel, set CRON_SECRET to the same value (or another secret you accept in syncAuth).

# Auth off by default
ENABLE_AUTH=false

# NOAA (optional override)
NOAA_API_BASE=https://services.swpc.noaa.gov
```

Copy from `backend/.env.example` and fill in values.

### Sync & cron

- **Local dev:** `POST /api/dashboard/sync` works without a secret when `NODE_ENV` is not `production`.
- **Production:** Set `SYNC_SECRET` (and on Vercel also `CRON_SECRET` for scheduled runs). Cron hits `GET /api/dashboard/sync` every 15 minutes (see `backend/vercel.json`).

### MongoDB

**Local:** run `mongod` and use `mongodb://localhost:27017/space-weather`.

**Atlas:** create a cluster and paste the connection string into `MONGODB_URI`.

## Frontend (`frontend/.env`)

```env
REACT_APP_API_URL=http://localhost:5001/api
```

For Vercel, set `REACT_APP_API_URL` to your deployed API base (e.g. `https://your-api.vercel.app/api`) **before** building the frontend.