const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

/** Remove options rejected by mongodb driver v6+ (e.g. useNewUrlParser in URI). */
function sanitizeMongoUri(uri) {
  if (!uri || typeof uri !== 'string') return uri;
  try {
    const u = new URL(uri);
    ['useNewUrlParser', 'useUnifiedTopology', 'usenewurlparser', 'useunifiedtopology'].forEach((k) => {
      u.searchParams.delete(k);
    });
    return u.href;
  } catch {
    return uri;
  }
}

const app = express();

// Middleware
const allowedOrigins = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];

if (process.env.FRONTEND_URL) {
  allowedOrigins.push(process.env.FRONTEND_URL);
}

app.use(cors({
  origin(origin, callback) {
    // Allow non-browser requests (no Origin header) and configured frontend origins.
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error(`CORS blocked for origin: ${origin}`));
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json());

// Database connection
mongoose.connect(sanitizeMongoUri(process.env.MONGODB_URI) || 'mongodb://localhost:27017/space-weather')
.then(() => console.log('MongoDB connected'))
.catch(err => console.error('MongoDB connection error:', err));

// Routes
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/alerts', require('./routes/alerts'));
app.use('/api/history', require('./routes/history'));
app.use('/api/cron', require('./routes/cron'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Start cron jobs only in local development (not on Vercel serverless)
if (process.env.NODE_ENV !== 'production') {
  const { startCronJobs } = require('./services/cronService');
  startCronJobs();
}

if (process.env.NODE_ENV !== 'production') {
  const PORT = process.env.PORT || 5001;
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

module.exports = app;

