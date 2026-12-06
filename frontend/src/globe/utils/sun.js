import * as THREE from 'three';

export function dayOfYearUTC(date) {
  const y = date.getUTCFullYear();
  const start = Date.UTC(y, 0, 1);
  const now = Date.UTC(y, date.getUTCMonth(), date.getUTCDate());
  return Math.floor((now - start) / 86400000) + 1;
}

// Sun direction in the sphere's LOCAL coordinate system (matches latLngToVec3).
// Earth model does NOT rotate — camera auto-rotates instead.
export function computeSunDir(date) {
  const n = dayOfYearUTC(date);
  const declDeg = 23.44 * Math.sin((2 * Math.PI * (284 + n)) / 365);

  const utcHours =
    date.getUTCHours() +
    date.getUTCMinutes() / 60 +
    date.getUTCSeconds() / 3600;

  const subSolarLon = (12 - utcHours) * 15;

  const phi   = (90 - declDeg) * (Math.PI / 180);
  const theta = (subSolarLon + 180) * (Math.PI / 180);

  return new THREE.Vector3(
    -Math.sin(phi) * Math.cos(theta),
     Math.cos(phi),
     Math.sin(phi) * Math.sin(theta),
  ).normalize();
}