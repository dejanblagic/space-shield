const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

// Validate critical environment variables on startup
if (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'your-secret-key-change-in-production') {
  console.warn('WARNING: JWT_SECRET is not set or is using the default placeholder. Set a strong secret in production.');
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

// CORS: restrict to known origins
const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:3000,http://localhost:3001')
  .split(',')
  .map((o) => o.trim());
app.use(cors({
  origin: allowedOrigins,
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// Body size limit to prevent large payload attacks
app.use(express.json({ limit: '1mb' }));

// Rate limiting
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later.' },
});
app.use('/api/', apiLimiter);

mongoose.connect(sanitizeMongoUri(process.env.MONGODB_URI) || 'mongodb://localhost:27017/space-weather')
  .then(() => console.log('MongoDB connected'))
  .catch(err => console.error('MongoDB connection error:', err));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/alerts', require('./routes/alerts'));
app.use('/api/history', require('./routes/history'));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

if (process.env.NODE_ENV !== 'production') {
  const PORT = process.env.PORT || 5001;
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

module.exports = app;
