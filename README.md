# Space Weather Alert Platform for Satellite Operators

A comprehensive MVP platform for monitoring space weather conditions and alerting satellite operators of potential risks.

## Features

- 🌐 Real-time space weather dashboard
- 📧 Automated email alert system
- 👤 Satellite operator account management
- 📊 Historical event log
- ⚠️ Risk status indicator (Safe/Caution/Danger)

## Tech Stack

### Frontend
- React
- Tailwind CSS
- Recharts (data visualization)

### Backend
- Node.js/Express
- MongoDB
- Cron jobs for data fetching
- Email notifications

## Data Sources

- NOAA SWPC API (Solar wind speed, geomagnetic K-index, solar flares, atmospheric drag)

## Getting Started

### Backend Setup
```bash
cd backend
npm install
npm run dev
```

### Frontend Setup
```bash
cd frontend
npm install
npm start
```

## Environment Variables

### Backend (.env)
Create a `.env` file in the `backend/` directory:

```env
# MongoDB
MONGODB_URI=mongodb://localhost:27017/space-weather

# Server
PORT=5001
NODE_ENV=development

# JWT Secret
JWT_SECRET=your-secret-key-change-in-production

# Email Configuration (for notifications)
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your-email@gmail.com
EMAIL_PASS=your-app-password
EMAIL_FROM=your-email@gmail.com

# NOAA SWPC API (public, no key needed)
NOAA_API_BASE=https://services.swpc.noaa.gov
```

**Note:** For Gmail, you'll need to generate an App Password (not your regular password) in your Google Account settings.

### Frontend (.env)
Create a `.env` file in the `frontend/` directory:

```env
REACT_APP_API_URL=http://localhost:5001/api
```

## Prerequisites

- Node.js (v14 or higher)
- MongoDB (running locally or MongoDB Atlas connection string)
- npm or yarn

## Installation

1. **Clone the repository** (if applicable)

2. **Install backend dependencies:**
```bash
cd backend
npm install
```

3. **Install frontend dependencies:**
```bash
cd frontend
npm install
```

4. **Set up MongoDB:**
   - Install MongoDB locally, or
   - Use MongoDB Atlas and update `MONGODB_URI` in backend `.env`

5. **Configure environment variables:**
   - Copy `.env.example` files (if available) or create `.env` files as shown above
   - Update with your actual values

## Running the Application

### Development Mode

1. **Start MongoDB** (if running locally):
```bash
mongod
```

2. **Start the backend server:**
```bash
cd backend
npm run dev
```
The backend will run on `http://localhost:5001`

3. **Start the frontend:**
```bash
cd frontend
npm start
```
The frontend will run on `http://localhost:3000`

### Production Build

**Backend:**
```bash
cd backend
npm start
```

**Frontend:**
```bash
cd frontend
npm run build
```
The build folder will contain the production-ready static files.

## Features Overview

### Dashboard
- Real-time space weather metrics
- Risk status indicator (Safe/Caution/Danger)
- Interactive charts showing trends over 24 hours
- Solar flare information

### Alerts
- View all received alerts
- Acknowledge alerts
- Email notifications when thresholds are exceeded

### History
- Browse historical space weather data
- Filter by date range
- View statistics

### Profile
- Update company and satellite information
- Configure alert thresholds
- Enable/disable email notifications

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login user
- `GET /api/auth/me` - Get current user
- `PUT /api/auth/me` - Update user profile

### Dashboard
- `GET /api/dashboard/current` - Get latest space weather data
- `GET /api/dashboard/recent` - Get recent data for charts

### Alerts
- `GET /api/alerts` - Get user alerts
- `PUT /api/alerts/:alertId/acknowledge` - Acknowledge alert
- `GET /api/alerts/unacknowledged/count` - Get unacknowledged count

### History
- `GET /api/history` - Get historical data
- `GET /api/history/stats` - Get statistics

## Data Fetching

The backend automatically fetches space weather data from NOAA SWPC API every 15 minutes using cron jobs. The system:
- Fetches solar wind speed, K-index, and solar flare data
- Calculates atmospheric drag
- Assesses risk status
- Sends email alerts to users when thresholds are exceeded

## License

ISC

