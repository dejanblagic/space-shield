const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const ENABLE_AUTH = process.env.ENABLE_AUTH === 'true';

if (ENABLE_AUTH) {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'your-secret-key-change-in-production') {
    console.warn('WARNING: ENABLE_AUTH is true but JWT_SECRET is missing or uses the default placeholder.');
  }
} else if (process.env.JWT_SECRET) {
  console.log('Auth API disabled (ENABLE_AUTH is not true). JWT_SECRET is ignored.');
}

if (!process.env.MONGODB_URI) {
  console.warn('WARNING: MONGODB_URI is not set. Falling back to local MongoDB.');
}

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

if (process.env.VERCEL || process.env.TRUST_PROXY === 'true') {
  app.set('trust proxy', 1);
}

const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:3000,http://localhost:3001')
  .split(',')
  .map((o) => o.trim());
app.use(cors({
  origin: allowedOrigins,
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

app.use(express.json({ limit: '1mb' }));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later.' },
});
app.use('/api/', apiLimiter);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many auth attempts, please try again later.' },
});

let cachedConnection = null;
async function connectToDatabase() {
  if (cachedConnection && mongoose.connection.readyState === 1) {
    return cachedConnection;
  }
  cachedConnection = mongoose.connect(
    sanitizeMongoUri(process.env.MONGODB_URI) || 'mongodb://localhost:27017/space-weather',
    { serverSelectionTimeoutMS: 15000 },
  );
  await cachedConnection;
  console.log('MongoDB connected');
  return cachedConnection;
}

app.use(async (req, res, next) => {
  try {
    await connectToDatabase();
    next();
  } catch (err) {
    console.error('MongoDB connection error:', err.message);
    res.status(503).json({ error: 'Database unavailable. Please try again shortly.' });
  }
});

if (ENABLE_AUTH) {
  app.use('/api/auth', authLimiter, require('./routes/auth'));
}

app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/alerts', require('./routes/alerts'));
app.use('/api/history', require('./routes/history'));

app.get('/api/health', async (req, res) => {
  const dbState = mongoose.connection.readyState;
  const states = { 0: 'disconnected', 1: 'connected', 2: 'connecting', 3: 'disconnecting' };
  res.json({
    status: dbState === 1 ? 'ok' : 'degraded',
    db: states[dbState] || 'unknown',
    authEnabled: ENABLE_AUTH,
    timestamp: new Date().toISOString(),
  });
});

if (process.env.NODE_ENV !== 'production') {
  const PORT = process.env.PORT || 5001;
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

module.exports = app;