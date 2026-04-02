const mongoose = require('mongoose');

const spaceWeatherDataSchema = new mongoose.Schema({
  timestamp: {
    type: Date,
    required: true,
    default: Date.now,
    index: true,
  },
  solarWindSpeed: {
    type: Number,
    required: true, // km/s
  },
  kIndex: {
    type: Number,
    required: true, // Geomagnetic K-index (0-9)
  },
  kpIndex: {
    type: Number, // Planetary K-index
  },
  solarWindDensity: {
    type: Number, // protons/cm^3
  },
  solarFlares: [{
    class: String, // X, M, C, B, A
    peakTime: Date,
    activeRegion: String,
  }],
  atmosphericDrag: {
    type: Number, // Calculated based on solar activity
  },
  riskStatus: {
    type: String,
    enum: ['Safe', 'Caution', 'Danger'],
    required: true,
  },
  source: {
    type: String,
    default: 'NOAA SWPC',
  },
}, {
  timestamps: true,
});

// Index for efficient queries
spaceWeatherDataSchema.index({ timestamp: -1 });

module.exports = mongoose.model('SpaceWeatherData', spaceWeatherDataSchema);

