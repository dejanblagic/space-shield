const express = require('express');
const SpaceWeatherData = require('../models/SpaceWeatherData');
const router = express.Router();

/**
 * Get historical space weather data
 */
router.get('/', async (req, res) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 100, 1), 500);
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const skip = (page - 1) * limit;

    const startDate = req.query.startDate ? new Date(req.query.startDate) : null;
    const endDate = req.query.endDate ? new Date(req.query.endDate) : null;

    if ((startDate && isNaN(startDate.getTime())) || (endDate && isNaN(endDate.getTime()))) {
      return res.status(400).json({ error: 'Invalid date format. Use ISO 8601 (e.g. 2025-01-01).' });
    }

    const query = {};
    if (startDate || endDate) {
      query.timestamp = {};
      if (startDate) query.timestamp.$gte = startDate;
      if (endDate) query.timestamp.$lte = endDate;
    }

    const history = await SpaceWeatherData.find(query)
      .sort({ timestamp: -1 })
      .limit(limit)
      .skip(skip)
      .select('timestamp solarWindSpeed kIndex kpIndex solarFlares atmosphericDrag riskStatus');

    const total = await SpaceWeatherData.countDocuments(query);

    res.json({
      history,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Get history error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * Get statistics for a date range
 */
router.get('/stats', async (req, res) => {
  try {
    const startDate = req.query.startDate ? new Date(req.query.startDate) : new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const endDate = req.query.endDate ? new Date(req.query.endDate) : new Date();

    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      return res.status(400).json({ error: 'Invalid date format. Use ISO 8601 (e.g. 2025-01-01).' });
    }

    const data = await SpaceWeatherData.find({
      timestamp: { $gte: startDate, $lte: endDate },
    }).select('solarWindSpeed kIndex atmosphericDrag riskStatus');

    if (data.length === 0) {
      return res.json({
        stats: {
          avgSolarWindSpeed: 0,
          maxSolarWindSpeed: 0,
          avgKIndex: 0,
          maxKIndex: 0,
          avgAtmosphericDrag: 0,
          riskStatusCounts: { Safe: 0, Caution: 0, Danger: 0 },
        },
      });
    }

    const stats = {
      avgSolarWindSpeed: data.reduce((sum, d) => sum + d.solarWindSpeed, 0) / data.length,
      maxSolarWindSpeed: Math.max(...data.map(d => d.solarWindSpeed)),
      minSolarWindSpeed: Math.min(...data.map(d => d.solarWindSpeed)),
      avgKIndex: data.reduce((sum, d) => sum + d.kIndex, 0) / data.length,
      maxKIndex: Math.max(...data.map(d => d.kIndex)),
      avgAtmosphericDrag: data.reduce((sum, d) => sum + d.atmosphericDrag, 0) / data.length,
      riskStatusCounts: {
        Safe: data.filter(d => d.riskStatus === 'Safe').length,
        Caution: data.filter(d => d.riskStatus === 'Caution').length,
        Danger: data.filter(d => d.riskStatus === 'Danger').length,
      },
    };

    res.json({ stats });
  } catch (error) {
    console.error('Get stats error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;

