const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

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

app.use(cors());
app.use(express.json());

mongoose.connect(sanitizeMongoUri(process.env.MONGODB_URI) || 'mongodb://localhost:27017/space-weather')
  .then(() => console.log('MongoDB connected'))
  .catch(err => console.error('MongoDB connection error:', err));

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
