const cron = require('node-cron');
const SpaceWeatherData = require('../models/SpaceWeatherData');
const AlertLog = require('../models/AlertLog');
const { fetchAllSpaceWeatherData } = require('./noaaService');
const { assessRiskStatus } = require('./riskAssessment');

// Default thresholds used for global alert logging
const DEFAULT_THRESHOLDS = {
  solarWindSpeed: 500,
  kIndex: 5,
};

/**
 * Fetch and store space weather data
 */
async function fetchAndStoreData() {
  try {
    console.log('Fetching space weather data...');
    const weatherData = await fetchAllSpaceWeatherData();

    const riskAssessment = assessRiskStatus(weatherData);

    const spaceWeatherRecord = new SpaceWeatherData({
      ...weatherData,
      riskStatus: riskAssessment.riskStatus,
    });

    await spaceWeatherRecord.save();
    console.log(`Space weather data saved: ${riskAssessment.riskStatus} status`);

    return { spaceWeatherRecord, riskAssessment };
  } catch (error) {
    console.error('Error fetching and storing data:', error);
    return null;
  }
}

/**
 * Check conditions against default thresholds and log alerts globally
 */
async function checkAndSendAlerts() {
  try {
    const latestData = await SpaceWeatherData.findOne().sort({ timestamp: -1 });
    if (!latestData) return;

    const { solarWindSpeed, kIndex, atmosphericDrag, solarFlares } = latestData;
    const riskAssessment = assessRiskStatus({ solarWindSpeed, kIndex, atmosphericDrag, solarFlares });

    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);

    const alertsToLog = [];

    if (riskAssessment.riskStatus === 'Danger') {
      alertsToLog.push({
        alertType: 'general',
        severity: 'Danger',
        message: `DANGER: ${riskAssessment.reasons.join('; ')}`,
      });
    } else {
      if (solarWindSpeed > DEFAULT_THRESHOLDS.solarWindSpeed) {
        alertsToLog.push({
          alertType: 'solar_wind',
          severity: 'Caution',
          message: `Solar wind speed (${solarWindSpeed.toFixed(0)} km/s) exceeds threshold (${DEFAULT_THRESHOLDS.solarWindSpeed} km/s)`,
        });
      }
      if (kIndex >= DEFAULT_THRESHOLDS.kIndex) {
        alertsToLog.push({
          alertType: 'k_index',
          severity: 'Caution',
          message: `K-index (${kIndex}) meets or exceeds threshold (${DEFAULT_THRESHOLDS.kIndex})`,
        });
      }
    }

    for (const alertData of alertsToLog) {
      const recentAlert = await AlertLog.findOne({
        alertType: alertData.alertType,
        severity: alertData.severity,
        timestamp: { $gte: oneHourAgo },
      });

      if (!recentAlert) {
        const alertLog = new AlertLog({
          ...alertData,
          spaceWeatherDataId: latestData._id,
        });
        await alertLog.save();
        console.log(`Alert logged: ${alertData.severity} - ${alertData.message}`);
      }
    }
  } catch (error) {
    console.error('Error checking alerts:', error);
  }
}

/**
 * Main cron job function
 */
async function runCronJob() {
  const result = await fetchAndStoreData();
  if (result) {
    await checkAndSendAlerts();
  }
}

/**
 * Start all cron jobs (development only)
 */
function startCronJobs() {
  cron.schedule('*/15 * * * *', runCronJob, {
    scheduled: true,
    timezone: 'UTC',
  });

  setTimeout(runCronJob, 5000);

  console.log('Cron jobs started: Data fetch every 15 minutes');
}

module.exports = {
  startCronJobs,
  fetchAndStoreData,
  checkAndSendAlerts,
};
