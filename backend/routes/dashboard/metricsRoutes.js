const express = require('express');
const SpaceWeatherData = require('../../models/SpaceWeatherData');

const router = express.Router();

router.get('/current', async (req, res) => {
  try {
    const latestData = await SpaceWeatherData.findOne().sort({ timestamp: -1 });

    if (!latestData) {
      return res.json({
        message: 'No data available yet. Data will be fetched automatically.',
        data: null,
      });
    }

    res.json({
      data: {
        timestamp: latestData.timestamp,
        solarWindSpeed: latestData.solarWindSpeed,
        kIndex: latestData.kIndex,
        kpIndex: latestData.kpIndex,
        solarFlares: latestData.solarFlares,
        atmosphericDrag: latestData.atmosphericDrag,
        solarWindDensity: latestData.solarWindDensity,
        riskStatus: latestData.riskStatus,
      },
    });
  } catch (error) {
    console.error('Dashboard error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/recent', async (req, res) => {
  try {
    const hours = Math.min(Math.max(parseInt(req.query.hours, 10) || 24, 1), 168);
    const cutoffTime = new Date(Date.now() - hours * 60 * 60 * 1000);

    const recentData = await SpaceWeatherData.find({
      timestamp: { $gte: cutoffTime },
    })
      .sort({ timestamp: 1 })
      .select('timestamp solarWindSpeed kIndex atmosphericDrag riskStatus')
      .limit(100);

    res.json({ data: recentData });
  } catch (error) {
    console.error('Recent data error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;