const mongoose = require('mongoose');

const alertLogSchema = new mongoose.Schema({
  alertType: {
    type: String,
    enum: ['solar_wind', 'k_index', 'solar_flare', 'atmospheric_drag', 'general'],
    required: true,
  },
  severity: {
    type: String,
    enum: ['Caution', 'Danger'],
    required: true,
  },
  message: {
    type: String,
    required: true,
  },
  spaceWeatherDataId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'SpaceWeatherData',
  },
  acknowledged: {
    type: Boolean,
    default: false,
  },
  acknowledgedAt: {
    type: Date,
  },
  timestamp: {
    type: Date,
    default: Date.now,
    index: true,
  },
}, {
  timestamps: true,
});

module.exports = mongoose.model('AlertLog', alertLogSchema);
