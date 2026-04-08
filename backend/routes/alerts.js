const express = require('express');
const AlertLog = require('../models/AlertLog');

const router = express.Router();

/**
 * Get all alerts (global, no auth required)
 */
router.get('/', async (req, res) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 50, 1), 200);
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const skip = (page - 1) * limit;

    const alerts = await AlertLog.find()
      .sort({ timestamp: -1 })
      .limit(limit)
      .skip(skip)
      .populate('spaceWeatherDataId', 'timestamp solarWindSpeed kIndex riskStatus');

    const total = await AlertLog.countDocuments();

    res.json({
      alerts,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Get alerts error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * Acknowledge an alert
 */
router.put('/:alertId/acknowledge', async (req, res) => {
  try {
    const alert = await AlertLog.findById(req.params.alertId);

    if (!alert) {
      return res.status(404).json({ error: 'Alert not found' });
    }

    alert.acknowledged = true;
    alert.acknowledgedAt = new Date();
    await alert.save();

    res.json({ message: 'Alert acknowledged', alert });
  } catch (error) {
    console.error('Acknowledge alert error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * Get unacknowledged alerts count
 */
router.get('/unacknowledged/count', async (req, res) => {
  try {
    const count = await AlertLog.countDocuments({ acknowledged: false });
    res.json({ count });
  } catch (error) {
    console.error('Get unacknowledged count error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
