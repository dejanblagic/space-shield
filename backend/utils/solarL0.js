/**
 * Approximate Carrington longitude of the apparent disk center (L0) in degrees [0, 360).
 * Uses the mean Carrington rotation period; adequate for Earth/far-side terminator visuals.
 * (Not IAU survey-grade — see SunPy sun.L0 for higher precision.)
 */
function carringtonL0Degrees(date = new Date()) {
  const JD = date.getTime() / 86400000 + 2440587.5;
  const n = JD - 2398140.2270;
  const rotation = n / 27.27523167514;
  const frac = rotation - Math.floor(rotation);
  let deg = frac * 360;
  if (deg < 0) deg += 360;
  return deg;
}

function carringtonL0Radians(date = new Date()) {
  return (carringtonL0Degrees(date) * Math.PI) / 180;
}

module.exports = { carringtonL0Degrees, carringtonL0Radians };
