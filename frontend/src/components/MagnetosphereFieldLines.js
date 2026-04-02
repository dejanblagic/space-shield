import React, { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/* ------------------------------------------------------------------ */
/*  Magnetopause standoff — Shue et al. (1998), simplified (no Bz)   */
/*  P_dyn [nPa] = 1.6726e-6 × n × v²                                */
/*  R_0   [R_E] = 11.4 × P_dyn^(-1/6.6)                             */
/* ------------------------------------------------------------------ */

export function magnetopauseStandoff(density, speed) {
  const n = Math.max(density, 0.1);
  const v = Math.max(speed, 100);
  const P_dyn = 1.6726e-6 * n * v * v;
  return 11.4 * Math.pow(P_dyn, -1 / 6.6); // R_E = scene units
}

/* ------------------------------------------------------------------ */
/*  Shue magnetopause shape                                           */
/*                                                                    */
/*  r(θ) = R_0 × (2 / (1 + cos θ))^α                                */
/*  θ = angle from the subsolar point (0 = facing Sun, π = tail)     */
/*  α = flaring parameter (0.58 quiet → 0.81 extreme storm)          */
/*                                                                    */
/*  Produces a teardrop that is compressed on the dayside and open    */
/*  toward the tail. The dayside nose at θ=0 is exactly R_0.         */
/* ------------------------------------------------------------------ */

function sharingAlpha(kp) {
  // Shue's α increases with activity: quiet ≈ 0.58, storm ≈ 0.81
  return 0.58 + 0.026 * Math.min(kp, 9);
}

/**
 * Build a wireframe geometry for the Shue magnetopause boundary.
 *
 * Returns a BufferGeometry (LineSegments) with:
 *   - THETA_RINGS latitude rings (const-θ circles around the sun axis)
 *   - PHI_MERID  meridional half-curves (const-φ, θ 0→THETA_MAX)
 *
 * All points are in world space, with the sun in the +X direction of
 * the local sun-aligned frame (rotated by quaternion from sunDir).
 */
function buildMagnetopauseBoundary(R_0, alpha, sunDir) {
  const THETA_MAX = (155 * Math.PI) / 180; // don't draw far into the tail
  const THETA_RINGS = [20, 40, 60, 80, 100, 120, 140].map((d) => (d * Math.PI) / 180);
  const PHI_MERIDS = 10; // meridional curves evenly spaced in azimuth
  const PTS_PER_RING = 80;
  const PTS_PER_MERID = 60;

  // Quaternion: rotate x-axis to align with sunDir
  const sunN = sunDir.clone().normalize();
  const xAxis = new THREE.Vector3(1, 0, 0);
  const quat = new THREE.Quaternion().setFromUnitVectors(xAxis, sunN);

  const positions = [];
  const thetas = [];

  // Helper: point on Shue surface at (θ, φ) → world Vec3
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

  // --- Latitude rings (const θ) ---
  for (const theta of THETA_RINGS) {
    for (let i = 0; i < PTS_PER_RING; i++) {
      const phiA = (i / PTS_PER_RING) * Math.PI * 2;
      const phiB = ((i + 1) / PTS_PER_RING) * Math.PI * 2;
      const a = shuePoint(theta, phiA);
      const b = shuePoint(theta, phiB);
      positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
      thetas.push(theta / Math.PI, theta / Math.PI); // normalised 0→1
    }
  }

  // --- Meridional curves (const φ) ---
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

/* ------------------------------------------------------------------ */
/*  Dipole field line geometry                                         */
/*  1 scene unit = 1 R_E, Earth sphere radius = 1                     */
/* ------------------------------------------------------------------ */

const DIPOLE_TILT = (11 * Math.PI) / 180;
const NUM_SEGMENTS = 80;
const L_SHELLS = [2, 3, 5, 7, 10];
const AZIMUTH_COUNT = 10;
const EARTH_SURFACE = 1.05;

const _dipoleAxis = new THREE.Vector3(Math.sin(DIPOLE_TILT), Math.cos(DIPOLE_TILT), 0).normalize();
const _basisX = new THREE.Vector3().crossVectors(_dipoleAxis, new THREE.Vector3(0, 0, 1)).normalize();
const _basisZ = new THREE.Vector3().crossVectors(_basisX, _dipoleAxis).normalize();

function generateFieldLineGeometry(sunDir, R_mp, kIndex) {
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
        const a = linePoints[i], b = linePoints[i + 1];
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

function smoothstep(e0, e1, x) {
  const t = Math.min(Math.max((x - e0) / (e1 - e0), 0), 1);
  return t * t * (3 - 2 * t);
}

/* ------------------------------------------------------------------ */
/*  Shader: dipole field lines — blue / indigo                        */
/* ------------------------------------------------------------------ */

const fieldVertexShader = /* glsl */ `
  attribute float aDist;
  varying float vDist;
  void main() {
    vDist = aDist;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fieldFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uKpNorm;
  varying float vDist;
  void main() {
    vec3 near = vec3(0.15, 0.55, 1.00);
    vec3 mid  = vec3(0.28, 0.22, 0.88);
    vec3 far  = vec3(0.48, 0.08, 0.68);
    float t1 = smoothstep(2.0,  6.0, vDist);
    float t2 = smoothstep(5.0, 10.0, vDist);
    vec3 color = mix(mix(near, mid, t1), far, t2);
    float pulse = 0.80 + 0.20 * sin(uTime * 1.2 + vDist * 0.8);
    float storm = 1.0 + uKpNorm * 0.5;
    float inner = smoothstep(1.05, 2.0, vDist);
    float outer = smoothstep(16.0, 5.0, vDist);
    gl_FragColor = vec4(color * 1.4, clamp(0.40 * inner * outer * pulse * storm, 0.0, 0.65));
  }
`;

/* ------------------------------------------------------------------ */
/*  Shader: current magnetopause boundary — cyan / teal               */
/* ------------------------------------------------------------------ */

const boundaryVertexShader = /* glsl */ `
  attribute float aTheta;   // angle from subsolar pt, normalised 0→1
  varying float vTheta;
  void main() {
    vTheta = aTheta;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const currentBoundaryFragmentShader = /* glsl */ `
  uniform float uTime;
  varying float vTheta;
  void main() {
    // Cyan on dayside, fading to cool blue on flanks, dim on tailside
    vec3 dayColor  = vec3(0.10, 0.85, 1.00);
    vec3 flankColor = vec3(0.20, 0.40, 0.90);
    vec3 tailColor  = vec3(0.15, 0.20, 0.65);
    float t = smoothstep(0.0, 0.55, vTheta);
    vec3 color = mix(dayColor, mix(flankColor, tailColor, smoothstep(0.4, 0.9, vTheta)), t);

    float pulse = 0.70 + 0.30 * sin(uTime * 0.8 + vTheta * 4.0);
    float tailFade = smoothstep(1.0, 0.55, vTheta); // fade out near tail
    float alpha = 0.30 * pulse * tailFade;

    gl_FragColor = vec4(color * 1.3, clamp(alpha, 0.0, 0.50));
  }
`;

/* ------------------------------------------------------------------ */
/*  Shader: forecast magnetopause boundary — orange / amber           */
/*  Animated: wave sweeps from the subsolar nose outward              */
/*  suggesting the CME pushing the boundary inward                    */
/* ------------------------------------------------------------------ */

const forecastBoundaryFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uUrgency;   // 0 = 48h away, 1 = imminent
  varying float vTheta;

  void main() {
    // Amber on dayside → red on flanks
    vec3 dayColor   = vec3(1.00, 0.75, 0.10);
    vec3 flankColor = vec3(1.00, 0.30, 0.08);
    vec3 tailColor  = vec3(0.80, 0.15, 0.05);
    float t = smoothstep(0.0, 0.7, vTheta);
    vec3 color = mix(dayColor, mix(flankColor, tailColor, smoothstep(0.35, 0.85, vTheta)), t);

    // Wave spreading from the subsolar nose (theta=0) outward, like CME impact
    float wave = 0.55 + 0.45 * sin(uTime * 2.5 + vTheta * 6.0);

    // Dashed appearance: periods of visibility keyed to a slower wave
    float dash = smoothstep(0.1, 0.5, sin(uTime * 0.8 + vTheta * 4.5));

    float urgencyBoost = 1.0 + uUrgency * 1.2;
    float tailFade = smoothstep(1.0, 0.50, vTheta);
    float alpha = 0.45 * wave * dash * urgencyBoost * tailFade;

    gl_FragColor = vec4(color * 1.8, clamp(alpha, 0.0, 0.75));
  }
`;

/* ------------------------------------------------------------------ */
/*  React Three Fiber component                                       */
/* ------------------------------------------------------------------ */

export default function MagnetosphereFieldLines({
  solarWindSpeed    = 400,
  solarWindDensity  = 5,
  kIndex            = 0,
  sunDir,
  stormForecast     = null, // { peakKp, expectedR_mp, msUntilPeak, severity }
}) {
  const fieldMatRef        = useRef();
  const curBoundMatRef     = useRef();
  const fcstBoundMatRef    = useRef();

  const dir = useMemo(() => sunDir || new THREE.Vector3(-1, 0, 0), [sunDir]);
  const alpha = sharingAlpha(kIndex);

  // Current real-time magnetopause standoff
  const R_mp = useMemo(
    () => magnetopauseStandoff(solarWindDensity, solarWindSpeed),
    [solarWindDensity, solarWindSpeed],
  );

  // Field lines (current conditions)
  const fieldGeom = useMemo(
    () => generateFieldLineGeometry(dir, R_mp, kIndex),
    [dir, R_mp, kIndex],
  );

  // Current magnetopause boundary wireframe
  const currentBoundaryGeom = useMemo(
    () => buildMagnetopauseBoundary(R_mp, alpha, dir),
    [R_mp, alpha, dir],
  );

  // Forecast magnetopause boundary wireframe (storm-compressed)
  const forecastBoundaryGeom = useMemo(() => {
    if (!stormForecast) return null;
    const fR_mp  = stormForecast.expectedR_mp  || R_mp;
    const fKp    = stormForecast.peakKp        || 0;
    const fAlpha = sharingAlpha(fKp);
    return buildMagnetopauseBoundary(fR_mp, fAlpha, dir);
  }, [stormForecast, R_mp, dir]);

  // Uniforms — created once, updated per-frame
  const fieldUniforms = useMemo(() => ({
    uTime:   { value: 0 },
    uKpNorm: { value: Math.min(kIndex / 9, 1) },
  }), []); // eslint-disable-line react-hooks/exhaustive-deps

  const curBoundUniforms = useMemo(() => ({
    uTime: { value: 0 },
  }), []);

  const fcstBoundUniforms = useMemo(() => ({
    uTime:    { value: 0 },
    uUrgency: { value: 0 },
  }), []);

  useFrame((_, delta) => {
    if (fieldMatRef.current) {
      fieldMatRef.current.uniforms.uTime.value   += delta;
      fieldMatRef.current.uniforms.uKpNorm.value  = Math.min(kIndex / 9, 1);
    }
    if (curBoundMatRef.current) {
      curBoundMatRef.current.uniforms.uTime.value += delta;
    }
    if (fcstBoundMatRef.current && stormForecast) {
      fcstBoundMatRef.current.uniforms.uTime.value += delta;
      const hoursAway = (stormForecast.msUntilPeak || 0) / 3_600_000;
      fcstBoundMatRef.current.uniforms.uUrgency.value =
        1 - Math.min(Math.max(hoursAway / 48, 0), 1);
    }
  });

  const sharedMat = {
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: boundaryVertexShader,
  };

  return (
    <>
      {/* Dipole field lines — current conditions */}
      <lineSegments geometry={fieldGeom} frustumCulled={false}>
        <shaderMaterial
          ref={fieldMatRef}
          vertexShader={fieldVertexShader}
          fragmentShader={fieldFragmentShader}
          uniforms={fieldUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </lineSegments>

      {/* Current magnetopause boundary — cyan wireframe */}
      <lineSegments geometry={currentBoundaryGeom} frustumCulled={false}>
        <shaderMaterial
          ref={curBoundMatRef}
          {...sharedMat}
          fragmentShader={currentBoundaryFragmentShader}
          uniforms={curBoundUniforms}
        />
      </lineSegments>

      {/* Forecast magnetopause boundary — orange/amber wireframe */}
      {forecastBoundaryGeom && (
        <lineSegments geometry={forecastBoundaryGeom} frustumCulled={false}>
          <shaderMaterial
            ref={fcstBoundMatRef}
            {...sharedMat}
            fragmentShader={forecastBoundaryFragmentShader}
            uniforms={fcstBoundUniforms}
          />
        </lineSegments>
      )}
    </>
  );
}
