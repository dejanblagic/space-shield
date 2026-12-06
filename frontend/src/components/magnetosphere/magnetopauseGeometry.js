import * as THREE from 'three';

export function magnetopauseStandoff(density, speed) {
  const n = Math.max(density, 0.1);
  const v = Math.max(speed, 100);
  const P_dyn = 1.6726e-6 * n * v * v;
  return 11.4 * Math.pow(P_dyn, -1 / 6.6);
}

function sharingAlpha(kp) {
  return 0.58 + 0.026 * Math.min(kp, 9);
}

export { sharingAlpha };

export function buildMagnetopauseBoundary(R_0, alpha, sunDir) {
  const THETA_MAX = (155 * Math.PI) / 180;
  const THETA_RINGS = [20, 40, 60, 80, 100, 120, 140].map((d) => (d * Math.PI) / 180);
  const PHI_MERIDS = 10;
  const PTS_PER_RING = 80;
  const PTS_PER_MERID = 60;

  const sunN = sunDir.clone().normalize();
  const xAxis = new THREE.Vector3(1, 0, 0);
  const quat = new THREE.Quaternion().setFromUnitVectors(xAxis, sunN);

  const positions = [];
  const thetas = [];

  const shuePoint = (theta, phi) => {
    const cosTheta = Math.cos(theta);
    const r = Math.min(R_0 * Math.pow(2 / (1 + cosTheta), alpha), R_0 * 22);
    const sinTheta = Math.sin(theta);
    const local = new THREE.Vector3(
      r * cosTheta,
      r * sinTheta * Math.cos(phi),
      r * sinTheta * Math.sin(phi),
    );
    return local.applyQuaternion(quat);
  };

  for (const theta of THETA_RINGS) {
    for (let i = 0; i < PTS_PER_RING; i++) {
      const phiA = (i / PTS_PER_RING) * Math.PI * 2;
      const phiB = ((i + 1) / PTS_PER_RING) * Math.PI * 2;
      const a = shuePoint(theta, phiA);
      const b = shuePoint(theta, phiB);
      positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
      thetas.push(theta / Math.PI, theta / Math.PI);
    }
  }

  for (let mi = 0; mi < PHI_MERIDS; mi++) {
    const phi = (mi / PHI_MERIDS) * Math.PI * 2;
    for (let i = 0; i < PTS_PER_MERID - 1; i++) {
      const thetaA = (i / (PTS_PER_MERID - 1)) * THETA_MAX;
      const thetaB = ((i + 1) / (PTS_PER_MERID - 1)) * THETA_MAX;
      const a = shuePoint(thetaA, phi);
      const b = shuePoint(thetaB, phi);
      positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
      thetas.push(thetaA / Math.PI, thetaB / Math.PI);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  geom.setAttribute('aTheta', new THREE.BufferAttribute(new Float32Array(thetas), 1));
  return geom;
}

const DIPOLE_TILT = (11 * Math.PI) / 180;
const NUM_SEGMENTS = 80;
const L_SHELLS = [2, 3, 5, 7, 10];
const AZIMUTH_COUNT = 10;
const EARTH_SURFACE = 1.05;

const _dipoleAxis = new THREE.Vector3(Math.sin(DIPOLE_TILT), Math.cos(DIPOLE_TILT), 0).normalize();
const _basisX = new THREE.Vector3().crossVectors(_dipoleAxis, new THREE.Vector3(0, 0, 1)).normalize();
const _basisZ = new THREE.Vector3().crossVectors(_basisX, _dipoleAxis).normalize();

function smoothstep(e0, e1, x) {
  const t = Math.min(Math.max((x - e0) / (e1 - e0), 0), 1);
  return t * t * (3 - 2 * t);
}

export function generateFieldLineGeometry(sunDir, R_mp, kIndex) {
  const kpNorm = Math.min(Math.max(kIndex, 0) / 9, 1);
  const tailStretch = 3.0 + kpNorm * 6.0;
  const sunN = sunDir.clone().normalize();

  const positions = [];
  const distances = [];

  for (const L of L_SHELLS) {
    for (let ai = 0; ai < AZIMUTH_COUNT; ai++) {
      const phi = (ai / AZIMUTH_COUNT) * Math.PI * 2;
      const meridianDir = new THREE.Vector3()
        .addScaledVector(_basisX, Math.cos(phi))
        .addScaledVector(_basisZ, Math.sin(phi))
        .normalize();

      const nightFraction = Math.max(0, -meridianDir.dot(sunN));
      const linePoints = [];

      for (let si = 0; si <= NUM_SEGMENTS; si++) {
        const lambda = -Math.PI / 2 + (Math.PI * si) / NUM_SEGMENTS;
        const cosLam = Math.cos(lambda);
        const sinLam = Math.sin(lambda);
        const r = L * cosLam * cosLam;

        const pt = new THREE.Vector3()
          .addScaledVector(_dipoleAxis, r * sinLam)
          .addScaledVector(meridianDir, r * cosLam);

        const sunDot = pt.dot(sunN);
        const dist = pt.length();

        if (dist > EARTH_SURFACE) {
          if (sunDot > 0) {
            const compressionRatio = Math.min(1.0, R_mp / L);
            const blend = smoothstep(0, R_mp * 0.7, sunDot);
            pt.multiplyScalar(1.0 - blend * (1.0 - compressionRatio));
          } else {
            const equatorialWeight = cosLam * cosLam;
            const tailPush = tailStretch * L * equatorialWeight * nightFraction * 0.5;
            pt.addScaledVector(sunN, -tailPush);
          }
        }
        linePoints.push({ pt: pt.clone(), dist: pt.length() });
      }

      for (let i = 0; i < linePoints.length - 1; i++) {
        const a = linePoints[i];
        const b = linePoints[i + 1];
        if (a.dist < EARTH_SURFACE && b.dist < EARTH_SURFACE) continue;
        positions.push(a.pt.x, a.pt.y, a.pt.z, b.pt.x, b.pt.y, b.pt.z);
        distances.push(a.dist, b.dist);
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  geom.setAttribute('aDist', new THREE.BufferAttribute(new Float32Array(distances), 1));
  return geom;
}