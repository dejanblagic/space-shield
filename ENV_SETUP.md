# Environment Variables Setup

## Backend Environment Variables

Create a `.env` file in the `backend/` directory with the following variables:

```env
# MongoDB
MONGODB_URI=mongodb://localhost:27017/space-weather

# Server
PORT=5001
NODE_ENV=development

# JWT Secret (change this in production!)
JWT_SECRET=your-secret-key-change-in-production

# Email Configuration (for notifications)
# For Gmail, use an App Password, not your regular password
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your-email@gmail.com
EMAIL_PASS=your-app-password
EMAIL_FROM=your-email@gmail.com

# NOAA SWPC API (public, no key needed)
NOAA_API_BASE=https://services.swpc.noaa.gov
```

## Frontend Environment Variables

Create a `.env` file in the `frontend/` directory with:

```env
REACT_APP_API_URL=http://localhost:5001/api
```

## Gmail App Password Setup

To use Gmail for email notifications:

1. Go to your Google Account settings
2. Enable 2-Step Verification
3. Go to App Passwords
4. Generate a new app password for "Mail"
5. Use this 16-character password in `EMAIL_PASS`

## MongoDB Setup

### Local MongoDB
Install MongoDB locally and ensure it's running:
```bash
mongod
```

### MongoDB Atlas (Cloud)
1. Create a free account at https://www.mongodb.com/cloud/atlas
2. Create a cluster
3. Get your connection string
4. Update `MONGODB_URI` in backend `.env` with your connection string

