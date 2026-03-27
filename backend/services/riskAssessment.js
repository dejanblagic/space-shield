/**
 * Assess risk level based on space weather parameters
 * Returns: 'Safe', 'Caution', or 'Danger'
 */
function assessRiskStatus(spaceWeatherData) {
  const { solarWindSpeed, kIndex, solarFlares, atmosphericDrag } = spaceWeatherData;
  
  let riskScore = 0;
  let reasons = [];

  // Solar wind speed assessment (normal: 300-500 km/s, high: >600 km/s)
  if (solarWindSpeed > 600) {
    riskScore += 2;
    reasons.push(`High solar wind speed: ${solarWindSpeed.toFixed(0)} km/s`);
  } else if (solarWindSpeed > 500) {
    riskScore += 1;
    reasons.push(`Elevated solar wind speed: ${solarWindSpeed.toFixed(0)} km/s`);
  }

  // K-index assessment (0-9 scale, 5+ is storm level)
  if (kIndex >= 7) {
    riskScore += 3;
    reasons.push(`Severe geomagnetic storm (K-index: ${kIndex})`);
  } else if (kIndex >= 5) {
    riskScore += 2;
    reasons.push(`Moderate geomagnetic storm (K-index: ${kIndex})`);
  } else if (kIndex >= 4) {
    riskScore += 1;
    reasons.push(`Minor geomagnetic activity (K-index: ${kIndex})`);
  }

  // Solar flare assessment
  const significantFlares = solarFlares.filter(flare => {
    const flareClass = flare.class?.toUpperCase() || '';
    return flareClass.startsWith('X') || flareClass.startsWith('M');
  });

  if (significantFlares.length > 0) {
    const xFlares = significantFlares.filter(f => f.class?.toUpperCase().startsWith('X'));
    if (xFlares.length > 0) {
      riskScore += 3;
      reasons.push(`${xFlares.length} X-class solar flare(s) detected`);
    } else {
      riskScore += 2;
      reasons.push(`${significantFlares.length} M-class solar flare(s) detected`);
    }
  }

  // Atmospheric drag assessment
  if (atmosphericDrag > 2.5) {
    riskScore += 2;
    reasons.push(`High atmospheric drag: ${atmosphericDrag.toFixed(2)}`);
  } else if (atmosphericDrag > 2.0) {
    riskScore += 1;
    reasons.push(`Elevated atmospheric drag: ${atmosphericDrag.toFixed(2)}`);
  }

  // Determine risk status
  let riskStatus;
  if (riskScore >= 5) {
    riskStatus = 'Danger';
  } else if (riskScore >= 2) {
    riskStatus = 'Caution';
  } else {
    riskStatus = 'Safe';
  }

  return {
    riskStatus,
    riskScore,
    reasons,
  };
}

/**
 * Check if alert should be triggered for a user based on their thresholds
 */
function shouldTriggerAlert(user, spaceWeatherData, riskAssessment) {
  const { alertThresholds } = user;
  const { solarWindSpeed, kIndex } = spaceWeatherData;
  const { riskStatus } = riskAssessment;

  // Always alert on Danger status
  if (riskStatus === 'Danger') {
    return {
      shouldAlert: true,
      severity: 'Danger',
      message: `DANGER: ${riskAssessment.reasons.join('; ')}`,
    };
  }

  // Check user-defined thresholds
  const alerts = [];

  if (solarWindSpeed > alertThresholds.solarWindSpeed) {
    alerts.push({
      shouldAlert: true,
      severity: 'Caution',
      message: `Solar wind speed (${solarWindSpeed.toFixed(0)} km/s) exceeds your threshold (${alertThresholds.solarWindSpeed} km/s)`,
    });
  }

  if (kIndex >= alertThresholds.kIndex) {
    alerts.push({
      shouldAlert: true,
      severity: 'Caution',
      message: `K-index (${kIndex}) meets or exceeds your threshold (${alertThresholds.kIndex})`,
    });
  }

  if (riskStatus === 'Caution' && alerts.length === 0) {
    alerts.push({
      shouldAlert: true,
      severity: 'Caution',
      message: `CAUTION: ${riskAssessment.reasons.join('; ')}`,
    });
  }

  if (alerts.length > 0) {
    return {
      shouldAlert: true,
      severity: alerts[0].severity,
      message: alerts.map(a => a.message).join('; '),
    };
  }

  return { shouldAlert: false };
}

module.exports = {
  assessRiskStatus,
  shouldTriggerAlert,
};

