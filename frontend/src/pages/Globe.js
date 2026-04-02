import React, { useState, useEffect, useRef, useMemo, useCallback, Suspense } from 'react';
import { Canvas, useFrame, useThree, useLoader } from '@react-three/fiber';
import { OrbitControls, Stars } from '@react-three/drei';
import * as THREE from 'three';
import axios from 'axios';
import { useTheme } from '../context/ThemeContext';
import MagnetosphereFieldLines, { magnetopauseStandoff } from '../components/MagnetosphereFieldLines';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';

function dayOfYearUTC(date) {
  const y = date.getUTCFullYear();
  const start = Date.UTC(y, 0, 1);
  const now = Date.UTC(y, date.getUTCMonth(), date.getUTCDate());
  return Math.floor((now - start) / 86400000) + 1;
}

// Sun direction in the sphere's LOCAL coordinate system (matches latLngToVec3).
// Earth model does NOT rotate — camera auto-rotates instead.
function computeSunDir(date) {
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

/* ------------------------------------------------------------------ */
/*  OVATION aurora texture builder                                    */
/*  Encodes intensity (0–255) in R channel — shader handles colour.  */
/* ------------------------------------------------------------------ */

/**
 * Build a seamless intensity texture from OVATION coordinates.
 * Higher threshold + gentle blur to keep aurora confined to the real oval.
 */
function buildOvationTexture(coordinates) {
  const W = 360;
  const H = 181;
  const THRESHOLD = 1.0;
  const MAX_VAL   = 10;

  const grid = new Float32Array(W * H);
  for (const [lon, lat, val] of coordinates) {
    if (val < THRESHOLD) continue;
    const x = ((lon + 180) % 360) | 0;
    const y = (90 - lat + 0.5) | 0;
    if (x >= 0 && x < W && y >= 0 && y < H) {
      grid[y * W + x] = Math.max(grid[y * W + x], val);
    }
  }

  const TW  = W * 3;
  const raw = document.createElement('canvas');
  raw.width = TW; raw.height = H;
  const rawCtx  = raw.getContext('2d');
  const imgData = rawCtx.createImageData(TW, H);
  const buf     = imgData.data;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const val = grid[y * W + x];
      if (val < THRESHOLD) continue;
      const t = Math.min((val - THRESHOLD) / (MAX_VAL - THRESHOLD), 1.0);
      const intensity = Math.round(Math.pow(t, 0.8) * 255);
      for (let tile = 0; tile < 3; tile++) {
        const idx = (y * TW + tile * W + x) * 4;
        buf[idx]     = intensity;
        buf[idx + 1] = 0;
        buf[idx + 2] = 0;
        buf[idx + 3] = intensity;
      }
    }
  }
  rawCtx.putImageData(imgData, 0, 0);

  const blurW = TW * 2, blurH = H * 2;
  const blurCanvas = document.createElement('canvas');
  blurCanvas.width = blurW; blurCanvas.height = blurH;
  const blurCtx = blurCanvas.getContext('2d');
  blurCtx.filter = 'blur(5px)';
  blurCtx.drawImage(raw, 0, 0, blurW, blurH);

  const outW = W * 2, outH = H * 2;
  const out = document.createElement('canvas');
  out.width = outW; out.height = outH;
  out.getContext('2d').drawImage(blurCanvas, outW, 0, outW, outH, 0, 0, outW, outH);

  const tex = new THREE.CanvasTexture(out);
  tex.needsUpdate = true;
  return tex;
}

/* ------------------------------------------------------------------ */
/*  Aurora shaders — realistic animated curtains                      */
/* ------------------------------------------------------------------ */

const auroraVertexShader = `
  varying vec2 vUv;
  varying vec3 vViewNormal;
  varying vec3 vLocalNormal;

  void main() {
    vUv          = uv;
    vViewNormal  = normalize(normalMatrix * normal);
    vLocalNormal = normalize(normal);
    gl_Position  = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const auroraFragmentShader = `
  uniform sampler2D uAuroraMap;
  uniform float     uTime;
  uniform vec3      uSunDir;
  uniform float     uKpIndex;

  varying vec2 vUv;
  varying vec3 vViewNormal;
  varying vec3 vLocalNormal;

  float hash(float n) { return fract(sin(n) * 43758.5453); }
  float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash2(i),            hash2(i + vec2(1,0)), f.x),
      mix(hash2(i+vec2(0,1)), hash2(i + vec2(1,1)), f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.1; a *= 0.5; }
    return v;
  }

  void main() {
    float raw = texture2D(uAuroraMap, vUv).r;
    if (raw < 0.02) { gl_FragColor = vec4(0.0); return; }

    /* ── Latitude-based auroral oval mask (Kp-responsive) ──────── */
    float latDeg = 90.0 - vUv.y * 180.0;
    float absLat = abs(latDeg);
    float kpN    = clamp(uKpIndex / 9.0, 0.0, 1.0);
    float latLow  = mix(60.0, 40.0, kpN);
    float latHigh = latLow + 18.0;
    float latMask = smoothstep(latLow, latHigh, absLat);
    raw *= latMask;
    if (raw < 0.02) { gl_FragColor = vec4(0.0); return; }

    /* ── Day/night fading ──────────────────────────────────────── */
    float sunDot   = dot(vLocalNormal, uSunDir);
    float nightFade = smoothstep(0.15, -0.3, sunDot);
    nightFade = max(nightFade, 0.04);
    raw *= nightFade;
    if (raw < 0.015) { gl_FragColor = vec4(0.0); return; }

    // Base oval glow (faint) so you can read full auroral region
    float baseGlow = smoothstep(0.02, 0.25, raw) * 0.55;

    /* ── Animated curtain structure ────────────────────────────── */
    float u = vUv.x, t = uTime;

    float sway  = sin(u * 25.0 + t * 0.4) * 0.5 + 0.5;
    sway       += sin(u * 11.0 - t * 0.25 + 1.2) * 0.3;
    sway        = clamp(sway / 1.3, 0.0, 1.0);

    float ray   = fbm(vec2(u * 80.0 + t * 0.03, t * 0.15));
    ray         = pow(max(ray, 0.0), 0.7);

    float flicker = 0.88 + 0.12 * sin(t * 3.0 + hash(u * 200.0) * 6.28);

    float dynMod    = (0.45 * ray + 0.35 * sway + 0.2) * flicker;
    float intensity = raw * dynMod;

    /* ── Altitude-proxy colours (distance from oval center) ────── */
    float ovalCenter = mix(68.0, 58.0, kpN);

    vec3 cGreen  = vec3(0.05, 0.95, 0.30);
    vec3 cTeal   = vec3(0.00, 0.78, 0.48);
    vec3 cRed    = vec3(0.82, 0.10, 0.08);
    vec3 cPurple = vec3(0.38, 0.04, 0.62);
    vec3 cWhite  = vec3(0.70, 1.00, 0.82);

    float colorVar = noise(vec2(u * 18.0 + t * 0.02, absLat * 0.3));
    vec3 color = mix(cGreen, cTeal, colorVar * 0.5);

    float poleward    = clamp((absLat - ovalCenter) / 12.0, 0.0, 1.0);
    color = mix(color, cRed, poleward * 0.45);

    float equatorward = clamp((ovalCenter - absLat) / 12.0, 0.0, 1.0);
    color = mix(color, cPurple, equatorward * 0.28);

    color = mix(color, cWhite, smoothstep(0.5, 0.85, intensity));

    /* ── Alpha with limb handling ──────────────────────────────── */
    float alphaBase = baseGlow * 0.22;
    float alphaCurt = smoothstep(0.0, 0.1, intensity) * 0.62;
    float facing = max(vViewNormal.z, 0.0);
    float limb = (0.3 + 0.7 * facing);
    float alpha = (alphaBase + alphaCurt) * limb;

    gl_FragColor = vec4(color, clamp(alpha, 0.0, 0.75));
  }
`;

const auroraForecastFragmentShader = `
  uniform sampler2D uAuroraMap;
  uniform vec3      uSunDir;
  uniform float     uKpIndex;

  varying vec2 vUv;
  varying vec3 vViewNormal;
  varying vec3 vLocalNormal;

  vec3 rampRYG(float t) {
    t = clamp(t, 0.0, 1.0);
    vec3 red = vec3(0.95, 0.15, 0.10);
    vec3 yellow = vec3(0.98, 0.90, 0.10);
    vec3 green = vec3(0.10, 1.00, 0.25);
    return (t < 0.5)
      ? mix(red, yellow, t * 2.0)
      : mix(yellow, green, (t - 0.5) * 2.0);
  }

  void main() {
    float raw = texture2D(uAuroraMap, vUv).r;
    if (raw < 0.01) { gl_FragColor = vec4(0.0); return; }

    // NOAA-style ring readability (use Kp to widen oval a bit)
    float latDeg = 90.0 - vUv.y * 180.0;
    float absLat = abs(latDeg);
    float kpN    = clamp(uKpIndex / 9.0, 0.0, 1.0);
    float latLow  = mix(60.0, 40.0, kpN);
    float latHigh = latLow + 18.0;
    float latMask = smoothstep(latLow, latHigh, absLat);

    float p = clamp(raw * 1.15, 0.0, 1.0) * latMask;
    if (p < 0.01) { gl_FragColor = vec4(0.0); return; }

    // Dim on day side, but keep visible
    float sunDot = dot(vLocalNormal, uSunDir);
    float night  = smoothstep(0.25, -0.25, sunDot);
    float dayDim = mix(0.35, 1.0, night);

    vec3 col = rampRYG(p);

    float facing = max(vViewNormal.z, 0.0);
    float limb = (0.25 + 0.75 * facing);
    float alpha = smoothstep(0.05, 0.35, p) * 0.70 * limb * dayDim;

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.8));
  }
`;

/* ------------------------------------------------------------------ */
/*  AuroraOverlay — OVATION data rendered as animated shader sphere   */
/* ------------------------------------------------------------------ */

function AuroraOverlay({ kIndex = 0, viewMode = 'curtains' }) {
  const [texture, setTexture] = useState(null);

  const uniforms = useRef({
    uAuroraMap: { value: null },
    uTime:      { value: 0 },
    uSunDir:    { value: new THREE.Vector3(-5, 2, 0).normalize() },
    uKpIndex:   { value: 0 },
  });

  useEffect(() => {
    uniforms.current.uKpIndex.value = kIndex;
  }, [kIndex]);

  const fetchOvation = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE_URL}/dashboard/aurora-ovation`);
      const json = res.data;
      const coords = json.coordinates;
      if (!Array.isArray(coords)) return;
      const tex = buildOvationTexture(coords);
      setTexture((prev) => {
        if (prev) prev.dispose();
        uniforms.current.uAuroraMap.value = tex;
        return tex;
      });
    } catch (err) {
      console.warn('OVATION fetch failed:', err.message);
    }
  }, []);

  useEffect(() => {
    fetchOvation();
    const id = setInterval(fetchOvation, 15 * 60 * 1000);
    return () => clearInterval(id);
  }, [fetchOvation]);

  useFrame(({ clock }) => {
    uniforms.current.uTime.value = clock.getElapsedTime();
    uniforms.current.uSunDir.value.copy(computeSunDir(new Date()));
  });

  if (!texture) return null;

  return (
    <mesh>
      <sphereGeometry args={[1.008, 128, 128]} />
      <shaderMaterial
          key={viewMode}
        vertexShader={auroraVertexShader}
        fragmentShader={viewMode === 'forecast' ? auroraForecastFragmentShader : auroraFragmentShader}
        uniforms={uniforms.current}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        side={THREE.FrontSide}
      />
    </mesh>
  );
}

/* ------------------------------------------------------------------ */
/*  Earth sphere with procedural dark/night surface                   */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/*  Convert lat/lng to 3D point on unit sphere                        */
/* ------------------------------------------------------------------ */

function latLngToVec3(lat, lng, radius = 1.002) {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lng + 180) * (Math.PI / 180);
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  );
}

/* ------------------------------------------------------------------ */
/*  Country border lines from GeoJSON                                 */
/* ------------------------------------------------------------------ */

function CountryBorders({ color = "#334455", opacity = 0.7 }) {
  const [lineSegments, setLineSegments] = useState(null);

  useEffect(() => {
    fetch('/countries.geojson')
      .then((r) => r.json())
      .then((geojson) => {
        const positions = [];

        for (const feature of geojson.features) {
          const { type, coordinates } = feature.geometry;

          const processRing = (ring) => {
            for (let i = 0; i < ring.length - 1; i++) {
              const a = latLngToVec3(ring[i][1], ring[i][0]);
              const b = latLngToVec3(ring[i + 1][1], ring[i + 1][0]);
              positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
            }
          };

          if (type === 'Polygon') {
            coordinates.forEach(processRing);
          } else if (type === 'MultiPolygon') {
            coordinates.forEach((poly) => poly.forEach(processRing));
          }
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        setLineSegments(geo);
      })
      .catch((err) => console.warn('Failed to load country borders:', err));
  }, []);

  if (!lineSegments) return null;

  return (
    <lineSegments geometry={lineSegments}>
      <lineBasicMaterial color={color} transparent opacity={opacity} />
    </lineSegments>
  );
}

/* ------------------------------------------------------------------ */
/*  Earth sphere with real texture + atmospheric rim shader            */
/* ------------------------------------------------------------------ */

const atmVertexShader = `
  varying vec3 vNormal;
  varying vec3 vPosition;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    vPosition = (modelViewMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const atmFragmentShader = `
  uniform vec3 uGlowColor;
  uniform float uIntensity;
  varying vec3 vNormal;
  varying vec3 vPosition;
  void main() {
    vec3 viewDir = normalize(-vPosition);
    float rim = 1.0 - max(dot(viewDir, vNormal), 0.0);
    rim = pow(rim, 2.8);
    gl_FragColor = vec4(uGlowColor, rim * uIntensity);
  }
`;

const earthVertexShader = `
  varying vec2 vUv;
  varying vec3 vLocalNormal;
  void main() {
    vUv = uv;
    vLocalNormal = normalize(normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const earthFragmentShader = `
  uniform sampler2D uDayMap;
  uniform sampler2D uNightMap;
  uniform vec3 uSunDir;
  uniform float uCloudSoftness;
  varying vec2 vUv;
  varying vec3 vLocalNormal;

  void main() {
    vec3 dayCol = texture2D(uDayMap, vUv).rgb;
    vec3 nightCol = texture2D(uNightMap, vUv).rgb;

    float ndl = dot(vLocalNormal, uSunDir);
    float terminator = smoothstep(-uCloudSoftness, uCloudSoftness, ndl);

    // Night brightness tuned so it's obvious without overpowering day
    vec3 nightBoost = nightCol * 1.35;
    vec3 col = mix(nightBoost, dayCol, terminator);

    // Slight atmospheric darkening on deep night side for contrast
    float nightDeep = smoothstep(0.2, -0.8, ndl);
    col *= mix(1.0, 0.92, nightDeep);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const earthBWFragmentShader = `
  uniform sampler2D uDayMap;
  uniform vec3 uSunDir;
  uniform float uCloudSoftness;
  varying vec2 vUv;
  varying vec3 vLocalNormal;

  float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
  vec3 blurDay(vec2 uv) {
    // Small blur kernel to remove relief/texture noise (keeps big land/ocean shapes)
    vec2 o = vec2(1.0 / 1024.0, 1.0 / 512.0);
    vec3 c = vec3(0.0);
    c += texture2D(uDayMap, uv).rgb * 0.36;
    c += texture2D(uDayMap, uv + vec2( o.x, 0.0)).rgb * 0.08;
    c += texture2D(uDayMap, uv + vec2(-o.x, 0.0)).rgb * 0.08;
    c += texture2D(uDayMap, uv + vec2(0.0,  o.y)).rgb * 0.08;
    c += texture2D(uDayMap, uv + vec2(0.0, -o.y)).rgb * 0.08;
    c += texture2D(uDayMap, uv + vec2( o.x,  o.y)).rgb * 0.08;
    c += texture2D(uDayMap, uv + vec2(-o.x,  o.y)).rgb * 0.08;
    c += texture2D(uDayMap, uv + vec2( o.x, -o.y)).rgb * 0.08;
    c += texture2D(uDayMap, uv + vec2(-o.x, -o.y)).rgb * 0.08;
    return c;
  }

  void main() {
    vec3 dayCol = blurDay(vUv);

    float ndl = dot(vLocalNormal, uSunDir);
    float terminator = smoothstep(-uCloudSoftness, uCloudSoftness, ndl);

    // Classify land vs ocean from blurred day texture:
    // oceans are typically blue-dominant; land is less blue-dominant.
    float blueDom = dayCol.b - max(dayCol.r, dayCol.g);
    float ocean = smoothstep(0.02, 0.18, blueDom);

    // Flat palette (NOAA-like), no relief.
    vec3 oceanCol = vec3(0.06, 0.07, 0.08);
    vec3 landCol  = vec3(0.25, 0.26, 0.27);
    vec3 col = mix(landCol, oceanCol, ocean);

    // Keep a subtle day/night cue, but much flatter than Curtains mode.
    float night = 1.0 - terminator;
    col *= mix(1.0, 0.78, night);

    gl_FragColor = vec4(col, 1.0);
  }
`;

function Earth({ kIndex, riskStatus, viewMode }) {
  const groupRef = useRef();
  const atmUniforms = useRef({
    uGlowColor: { value: new THREE.Color('#06b6d4') },
    uIntensity: { value: 0.6 },
  });
  const earthUniforms = useRef({
    uDayMap: { value: null },
    uNightMap: { value: null },
  uSunDir: { value: new THREE.Vector3(-5, 2, 0).normalize() },
    uCloudSoftness: { value: 0.14 },
  });

  // Load real Earth textures
  const dayTexture = useLoader(THREE.TextureLoader, '/earth-day.jpg');
  const nightTexture = useLoader(THREE.TextureLoader, '/earth-night.jpg');

  useEffect(() => {
    const glowColors = { Danger: '#ff2244', Caution: '#ffaa00', Safe: '#06b6d4' };
    atmUniforms.current.uGlowColor.value.set(glowColors[riskStatus] || '#06b6d4');
    atmUniforms.current.uIntensity.value = 0.4 + (kIndex / 9) * 0.6;
  }, [riskStatus, kIndex]);

  useEffect(() => {
    earthUniforms.current.uDayMap.value = dayTexture;
    earthUniforms.current.uNightMap.value = nightTexture;
  }, [dayTexture, nightTexture]);

  useFrame(() => {
    earthUniforms.current.uSunDir.value.copy(computeSunDir(new Date()));
  });

  return (
    <group ref={groupRef} rotation={[0.15, 0, 0.05]}>
      {/* Day side (lit by sun from left) */}
      <mesh>
        <sphereGeometry args={[1, 64, 64]} />
        <shaderMaterial
          key={viewMode}
          vertexShader={earthVertexShader}
          fragmentShader={viewMode === 'forecast' ? earthBWFragmentShader : earthFragmentShader}
          uniforms={earthUniforms.current}
        />
      </mesh>

      {/* Country borders */}
      <CountryBorders
        color={viewMode === 'forecast' ? '#aab2bd' : '#334455'}
        opacity={viewMode === 'forecast' ? 0.85 : 0.7}
      />

      {/* OVATION aurora overlay — inside group so it rotates with Earth */}
      <AuroraOverlay kIndex={kIndex} viewMode={viewMode} />

      {/* Atmosphere rim glow */}
      <mesh>
        <sphereGeometry args={[1.03, 64, 64]} />
        <shaderMaterial
          vertexShader={atmVertexShader}
          fragmentShader={atmFragmentShader}
          uniforms={atmUniforms.current}
          transparent
          side={THREE.BackSide}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/*  Atmosphere glow shell                                             */
/* ------------------------------------------------------------------ */


/* ------------------------------------------------------------------ */
/*  Solar wind particles streaming toward Earth                       */
/* ------------------------------------------------------------------ */

function SolarWindParticles({ speed = 400, count = 200 }) {
  const ref = useRef();
  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = -5 - Math.random() * 5;     // Start from left (sun side)
      arr[i * 3 + 1] = (Math.random() - 0.5) * 3;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 3;
    }
    return arr;
  }, [count]);

  useFrame(() => {
    if (!ref.current) return;
    const pos = ref.current.geometry.attributes.position;
    const speedFactor = Math.min(speed, 1000) / 400 * 0.03;
    for (let i = 0; i < count; i++) {
      pos.array[i * 3] += speedFactor;
      if (pos.array[i * 3] > 2) {
        pos.array[i * 3] = -5 - Math.random() * 3;
        pos.array[i * 3 + 1] = (Math.random() - 0.5) * 3;
        pos.array[i * 3 + 2] = (Math.random() - 0.5) * 3;
      }
    }
    pos.needsUpdate = true;
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          array={positions}
          count={count}
          itemSize={3}
        />
      </bufferGeometry>
      <pointsMaterial
        color="#ffcc44"
        size={0.015}
        transparent
        opacity={0.6}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  );
}

/* ------------------------------------------------------------------ */
/*  Camera auto-rotate controller                                     */
/* ------------------------------------------------------------------ */

function CameraController({ showMagnetosphere }) {
  const { camera } = useThree();
  useEffect(() => {
    camera.position.set(0, 0.5, 2.8);
    camera.lookAt(0, 0, 0);
  }, [camera]);
  return (
    <OrbitControls
      enableZoom
      enablePan={false}
      minDistance={1.8}
      maxDistance={showMagnetosphere ? 22 : 5}
      autoRotate
      autoRotateSpeed={0.3}
      enableDamping
      dampingFactor={0.05}
    />
  );
}

/* ------------------------------------------------------------------ */
/*  Main scene                                                        */
/* ------------------------------------------------------------------ */

function GlobeScene({ data, viewMode, showMagnetosphere, stormForecast }) {
  const kIndex = data?.kIndex || 0;
  const riskStatus = data?.riskStatus || 'Safe';
  const windSpeed = data?.solarWindSpeed || 400;
  const sunDir = useMemo(() => computeSunDir(new Date()), []);

  useFrame(() => {
    sunDir.copy(computeSunDir(new Date()));
  });

  return (
    <>
      <ambientLight intensity={0.15} />
      <directionalLight position={sunDir.clone().multiplyScalar(6)} intensity={0.4} color="#ffe0b2" />

      <Earth kIndex={kIndex} riskStatus={riskStatus} viewMode={viewMode} />

      {/* Solar wind particles */}
      <SolarWindParticles speed={windSpeed} count={Math.min(Math.floor(windSpeed / 2), 400)} />

      {/* Magnetosphere field lines */}
      {showMagnetosphere && (
        <MagnetosphereFieldLines
          solarWindSpeed={windSpeed}
          solarWindDensity={data?.solarWindDensity || 5}
          kIndex={kIndex}
          sunDir={sunDir}
          stormForecast={stormForecast}
        />
      )}

      {/* Stars background */}
      <Stars radius={50} depth={40} count={3000} factor={3} saturation={0} fade speed={0.5} />

      <CameraController showMagnetosphere={showMagnetosphere} />
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  HUD overlay components (HTML on top of canvas)                    */
/* ------------------------------------------------------------------ */

function HudTopBar({ data, liveTime, magnetopauseDistance, stormForecast }) {
  const riskStatus = data?.riskStatus || 'Safe';
  const dotColor = { Danger: 'bg-red-500', Caution: 'bg-yellow-500', Safe: 'bg-emerald-500' };
  const textColor = { Danger: 'text-red-500', Caution: 'text-yellow-400', Safe: 'text-emerald-400' };
  const borderColor = { Danger: 'border-red-500/30', Caution: 'border-yellow-500/30', Safe: 'border-emerald-500/30' };

  return (
    <div className="absolute top-0 left-0 right-0 z-10 pointer-events-none">
      {/* Ticker bar */}
      <div className="flex items-center justify-between px-4 py-2 bg-black/60 backdrop-blur-md border-b border-white/[0.06]">
        <div className="flex items-center gap-6">
          <div className={`flex items-center gap-2 px-3 py-1 rounded border ${borderColor[riskStatus]} bg-black/40`}>
            <span className={`text-xs font-bold uppercase tracking-wider ${textColor[riskStatus]}`}>
              {riskStatus === 'Safe' ? 'NOMINAL' : riskStatus === 'Caution' ? 'ELEVATED' : 'CRITICAL'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${dotColor[riskStatus]} animate-pulse`} />
            <span className="text-[10px] font-mono uppercase tracking-widest text-emerald-400">Live Tracking</span>
          </div>
        </div>
        <div className="text-[10px] font-mono text-zinc-500">
          {liveTime}
        </div>
      </div>

      {/* Stock-ticker-style data bar */}
      <div className="flex items-center gap-6 px-4 py-1.5 bg-black/40 border-b border-white/[0.04] overflow-x-auto">
        {data && (
          <>
            <TickerItem
              label="WIND"
              value={`${data.solarWindSpeed?.toFixed(0) || '---'}`}
              unit="km/s"
              change={data.solarWindSpeed > 500 ? 'up' : 'neutral'}
            />
            <TickerItem
              label="KP"
              value={data.kIndex?.toFixed(1) || '---'}
              change={data.kIndex >= 5 ? 'up' : data.kIndex >= 3 ? 'neutral' : 'down'}
            />
            <TickerItem
              label="DRAG"
              value={data.atmosphericDrag?.toFixed(2) || '---'}
              change={data.atmosphericDrag > 2.0 ? 'up' : 'neutral'}
            />
            <TickerItem
              label="FLARES"
              value={`${data.solarFlares?.length || 0}`}
              change={data.solarFlares?.length > 0 ? 'up' : 'neutral'}
            />
            <TickerItem
              label="SHIELD"
              value={magnetopauseDistance?.toFixed(1) || '---'}
              unit="Rₑ"
              change={magnetopauseDistance != null && magnetopauseDistance < 7 ? 'up' : 'neutral'}
            />
            {stormForecast && (() => {
              const h = Math.floor((stormForecast.msUntilPeak || 0) / 3_600_000);
              const m = Math.floor(((stormForecast.msUntilPeak || 0) % 3_600_000) / 60_000);
              return (
                <TickerItem
                  label="⚡ STORM"
                  value={h > 0 ? `in ~${h}h` : h === 0 && m > 0 ? `in ~${m}m` : 'now'}
                  unit={`Kp${stormForecast.peakKp?.toFixed(1)}`}
                  change="up"
                />
              );
            })()}
          </>
        )}
      </div>
    </div>
  );
}

function TickerItem({ label, value, unit, change }) {
  const changeColors = {
    up: 'text-red-400',
    down: 'text-emerald-400',
    neutral: 'text-zinc-400',
  };
  const arrows = { up: '\u25B2', down: '\u25BC', neutral: '' };

  return (
    <div className="flex items-center gap-2 shrink-0">
      <span className="text-[10px] font-mono font-bold text-white/60 uppercase">{label}</span>
      <span className="text-xs font-mono font-bold text-white">
        {value}
        {unit && <span className="text-white/40 ml-0.5 text-[10px]">{unit}</span>}
      </span>
      {arrows[change] && (
        <span className={`text-[9px] ${changeColors[change]}`}>{arrows[change]}</span>
      )}
    </div>
  );
}

function HudSidePanel({ data, viewMode, setViewMode, showMagnetosphere, setShowMagnetosphere, magnetopauseDistance, stormForecast }) {
  const kIndex = data?.kIndex || 0;
  const riskStatus = data?.riskStatus || 'Safe';

  // Aurora visibility based on K-index
  const auroraVisibility = useMemo(() => {
    if (kIndex >= 8) return { text: 'Visible to ~30° latitude', level: 'EXTREME' };
    if (kIndex >= 6) return { text: 'Visible to ~45° latitude', level: 'HIGH' };
    if (kIndex >= 4) return { text: 'Visible to ~55° latitude', level: 'MODERATE' };
    if (kIndex >= 2) return { text: 'Visible near polar regions', level: 'LOW' };
    return { text: 'Minimal activity', level: 'QUIET' };
  }, [kIndex]);

  if (!data) return null;

  const levelColors = {
    EXTREME: 'text-red-400 border-red-500/30',
    HIGH: 'text-orange-400 border-orange-500/30',
    MODERATE: 'text-yellow-400 border-yellow-500/30',
    LOW: 'text-cyan-400 border-cyan-500/30',
    QUIET: 'text-emerald-400 border-emerald-500/30',
  };

  return (
    <div className="absolute right-4 top-24 z-10 w-56 pointer-events-auto">
      <div className="rounded border border-white/[0.08] bg-black/70 backdrop-blur-md overflow-hidden">
        <div className="px-3 py-2 border-b border-white/[0.06] flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 animate-pulse" />
          <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-white/70">
            Geomagnetic Activity
          </span>
        </div>

        <div className="p-3 space-y-3">
          <div className="rounded border border-white/[0.06] bg-black/40 px-2.5 py-2">
            <div className="flex items-center justify-between mb-1">
              <div className="text-[10px] font-mono uppercase text-zinc-500">View mode</div>
              <div className="text-[9px] font-mono text-zinc-600 uppercase tracking-wider">
                {viewMode === 'forecast' ? 'FORECAST' : 'CURTAINS'}
              </div>
            </div>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setViewMode('curtains')}
                className={`flex-1 rounded px-2 py-1 text-[10px] font-mono font-bold uppercase tracking-wider border transition ${
                  viewMode === 'curtains'
                    ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                    : 'bg-black/30 text-zinc-400 border-white/[0.08] hover:border-white/[0.14]'
                }`}
              >
                Curtains
              </button>
              <button
                type="button"
                onClick={() => setViewMode('forecast')}
                className={`flex-1 rounded px-2 py-1 text-[10px] font-mono font-bold uppercase tracking-wider border transition ${
                  viewMode === 'forecast'
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : 'bg-black/30 text-zinc-400 border-white/[0.08] hover:border-white/[0.14]'
                }`}
              >
                Forecast
              </button>
            </div>
          </div>

          {/* K-Index gauge */}
          <div>
            <div className="flex items-baseline justify-between mb-1">
              <span className="text-[10px] font-mono uppercase text-zinc-500">K-Index</span>
              <span className="text-lg font-mono font-bold text-white">{kIndex.toFixed(1)}</span>
            </div>
            <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-1000"
                style={{
                  width: `${(kIndex / 9) * 100}%`,
                  background: riskStatus === 'Danger'
                    ? 'linear-gradient(90deg, #ef4444, #dc2626)'
                    : riskStatus === 'Caution'
                    ? 'linear-gradient(90deg, #f59e0b, #d97706)'
                    : 'linear-gradient(90deg, #06b6d4, #0891b2)',
                }}
              />
            </div>
          </div>

          {/* Aurora forecast */}
          <div className={`rounded border px-2.5 py-2 ${levelColors[auroraVisibility.level]}`}>
            <div className="flex items-center justify-between mb-0.5">
              <div className="text-[10px] font-mono font-bold uppercase tracking-wider">
                Aurora — {auroraVisibility.level}
              </div>
              <div className="text-[9px] font-mono text-zinc-600 uppercase tracking-wider">OVATION</div>
            </div>
            <div className="text-[10px] font-mono text-zinc-400">
              {auroraVisibility.text}
            </div>
          </div>

          {/* Magnetosphere toggle */}
          <div className="rounded border border-white/[0.06] bg-black/40 px-2.5 py-2">
            <div className="flex items-center justify-between mb-1">
              <div className="text-[10px] font-mono uppercase text-zinc-500">Magnetosphere</div>
            </div>
            <button
              type="button"
              onClick={() => setShowMagnetosphere(prev => !prev)}
              className={`w-full rounded px-2 py-1 text-[10px] font-mono font-bold uppercase tracking-wider border transition ${
                showMagnetosphere
                  ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                  : 'bg-black/30 text-zinc-400 border-white/[0.08] hover:border-white/[0.14]'
              }`}
            >
              {showMagnetosphere ? 'ON' : 'OFF'}
            </button>
            {showMagnetosphere && (
              <div className="mt-2 space-y-1.5">
                {/* Legend: what the two boundary colours mean */}
                <div className="flex items-center gap-2">
                  <span className="w-3 h-0.5 bg-cyan-400 rounded-full shrink-0" />
                  <span className="text-[10px] font-mono text-zinc-400">
                    Now&nbsp;
                    {magnetopauseDistance != null && (
                      <span className="text-white font-bold">{magnetopauseDistance.toFixed(1)} Rₑ</span>
                    )}
                  </span>
                </div>
                {stormForecast && (
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-0.5 bg-orange-400 rounded-full shrink-0" style={{background:'repeating-linear-gradient(90deg,#fb923c 0 4px,transparent 4px 8px)'}} />
                    <span className="text-[10px] font-mono text-zinc-400">
                      Storm&nbsp;
                      <span className="text-orange-300 font-bold">{stormForecast.expectedR_mp?.toFixed(1)} Rₑ</span>
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Incoming storm forecast */}
          {stormForecast && (
            <div className="rounded border border-orange-500/25 bg-orange-500/5 px-2.5 py-2">
              <div className="flex items-center justify-between mb-1.5">
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-orange-400">
                  ⚡ Incoming Storm
                </div>
                <div className={`text-[9px] font-mono uppercase px-1.5 py-0.5 rounded border ${
                  stormForecast.severity === 'Extreme' ? 'text-red-400 border-red-500/40 bg-red-500/10' :
                  stormForecast.severity === 'Severe'  ? 'text-orange-400 border-orange-500/40 bg-orange-500/10' :
                  'text-yellow-400 border-yellow-500/40 bg-yellow-500/10'
                }`}>{stormForecast.severity}</div>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                <div>
                  <div className="text-[9px] font-mono text-zinc-600 uppercase">Peak Kp</div>
                  <div className="text-sm font-mono font-bold text-orange-300">{stormForecast.peakKp?.toFixed(1)}</div>
                </div>
                <div>
                  <div className="text-[9px] font-mono text-zinc-600 uppercase">Shield drops to</div>
                  <div className="text-sm font-mono font-bold text-red-300">
                    {stormForecast.expectedR_mp?.toFixed(1)} <span className="text-[9px] text-zinc-500">Rₑ</span>
                  </div>
                </div>
              </div>
              <div className="mt-1.5 pt-1.5 border-t border-orange-500/15">
                <div className="text-[9px] font-mono text-zinc-600 uppercase mb-0.5">Impact in</div>
                <div className="text-[11px] font-mono text-orange-300">
                  {stormForecast.msUntilPeak > 0 ? (() => {
                    const h = Math.floor(stormForecast.msUntilPeak / 3_600_000);
                    const m = Math.floor((stormForecast.msUntilPeak % 3_600_000) / 60_000);
                    return h > 0 ? `~${h}h ${m}m` : `~${m} min`;
                  })() : 'Arriving now'}
                </div>
              </div>
            </div>
          )}

          {/* Solar wind */}
          <div>
            <div className="text-[10px] font-mono uppercase text-zinc-500 mb-1">Solar Wind</div>
            <div className="flex items-baseline gap-1">
              <span className="text-sm font-mono font-bold text-white">
                {data.solarWindSpeed?.toFixed(0) || '---'}
              </span>
              <span className="text-[10px] font-mono text-zinc-500">km/s</span>
            </div>
          </div>

          {/* Flares */}
          {data.solarFlares && data.solarFlares.length > 0 && (
            <div>
              <div className="text-[10px] font-mono uppercase text-zinc-500 mb-1.5">Recent Flares</div>
              <div className="space-y-1">
                {data.solarFlares.slice(0, 3).map((flare, i) => (
                  <div key={i} className="flex items-center justify-between">
                    <span className={`text-xs font-mono font-bold ${
                      flare.class?.startsWith('X') ? 'text-red-400' :
                      flare.class?.startsWith('M') ? 'text-orange-400' : 'text-yellow-400'
                    }`}>
                      {flare.class}
                    </span>
                    <span className="text-[10px] font-mono text-zinc-600">
                      {new Date(flare.peakTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function HudBottomBar({ data }) {
  const reports = useMemo(() => {
    const items = [];
    if (!data) return items;

    if (data.riskStatus === 'Danger') {
      items.push('GEOMAGNETIC STORM WARNING: Kp index indicates severe storm conditions');
    }
    if (data.solarWindSpeed > 600) {
      items.push(`HIGH SPEED SOLAR WIND: ${data.solarWindSpeed.toFixed(0)} km/s — elevated atmospheric drag expected`);
    }
    if (data.solarFlares?.some(f => f.class?.startsWith('X'))) {
      items.push('X-CLASS FLARE DETECTED: Possible radiation storm and radio blackout');
    }
    if (data.solarFlares?.some(f => f.class?.startsWith('M'))) {
      items.push('M-CLASS FLARE ACTIVITY: Minor radio blackouts possible at high latitudes');
    }
    if (data.kIndex >= 5) {
      items.push(`AURORA ALERT: Geomagnetic activity (Kp=${data.kIndex.toFixed(1)}) may produce visible aurora at mid-latitudes`);
    }
    if (items.length === 0) {
      items.push('NOMINAL CONDITIONS: No significant space weather events detected');
    }
    return items;
  }, [data]);

  return (
    <div className="absolute bottom-0 left-0 right-0 z-10 pointer-events-none">
      <div className="flex items-center px-4 py-2.5 bg-black/60 backdrop-blur-md border-t border-white/[0.06] overflow-hidden">
        <div className="flex items-center gap-3 shrink-0 mr-4">
          <div className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider ${
            data?.riskStatus === 'Danger' ? 'bg-red-500/20 text-red-400 border border-red-500/30' :
            data?.riskStatus === 'Caution' ? 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30' :
            'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
          }`}>
            {data?.riskStatus === 'Danger' ? 'Critical' : data?.riskStatus === 'Caution' ? 'Advisory' : 'Clear'}
          </div>
        </div>
        <div className="overflow-hidden whitespace-nowrap flex-1">
          {/* Duplicate messages for seamless loop */}
          <div className="inline-block animate-marquee">
            {[...reports, ...reports].map((msg, i) => (
              <span key={i} className="text-[11px] font-mono text-zinc-400 mr-12">
                <span className={`font-bold mr-2 ${
                  data?.riskStatus === 'Danger' ? 'text-red-400' :
                  data?.riskStatus === 'Caution' ? 'text-yellow-400' : 'text-emerald-400'
                }`}>
                  {data?.riskStatus === 'Danger' ? 'CRITICAL' : data?.riskStatus === 'Caution' ? 'ADVISORY' : 'INFO'}
                </span>
                {msg}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Globe page                                                        */
/* ------------------------------------------------------------------ */

const Globe = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [liveTime, setLiveTime] = useState('');
  const [viewMode, setViewMode] = useState('curtains');
  const [showMagnetosphere, setShowMagnetosphere] = useState(false);
  const [stormForecast, setStormForecast] = useState(null);
  const { resolvedTheme } = useTheme();

  const fetchData = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE_URL}/dashboard/current`);
      setData(res.data.data);
      setError('');
    } catch (err) {
      console.error('Globe data fetch error:', err);
      setError('Failed to load space weather data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 60000);
    return () => clearInterval(interval);
  }, [fetchData]);

  // Kp storm forecast — refresh every 10 minutes
  const fetchStormForecast = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE_URL}/dashboard/kp-forecast`);
      setStormForecast(res.data.stormForecast || null);
    } catch (err) {
      console.warn('Storm forecast fetch error:', err.message);
    }
  }, []);

  useEffect(() => {
    fetchStormForecast();
    const interval = setInterval(fetchStormForecast, 10 * 60 * 1000);
    return () => clearInterval(interval);
  }, [fetchStormForecast]);

  // Live clock
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      setLiveTime(
        now.toLocaleString('en-US', {
          timeZone: 'UTC',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        }) + ' UTC'
      );
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);

  const magnetopauseDistance = useMemo(() => {
    if (!data) return null;
    return magnetopauseStandoff(data.solarWindDensity || 5, data.solarWindSpeed || 400);
  }, [data]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-3.5rem)] bg-black">
        <div className="text-zinc-500 text-xs font-mono uppercase tracking-wider animate-pulse">
          Initializing Globe...
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-3.5rem)] bg-black">
        <div className="text-red-400 text-xs font-mono uppercase tracking-wider">{error}</div>
      </div>
    );
  }

  return (
    <div className="relative h-[calc(100vh-3.5rem)] bg-black overflow-hidden select-none">
      {/* Three.js Canvas */}
      <Canvas
        gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
        dpr={[1, 2]}
        camera={{ fov: 45, near: 0.1, far: 500 }}
        style={{ background: '#000000' }}
      >
        <Suspense fallback={null}>
          <GlobeScene data={data} viewMode={viewMode} showMagnetosphere={showMagnetosphere} stormForecast={stormForecast} />
        </Suspense>
      </Canvas>

      {/* HUD Overlays */}
      <HudTopBar data={data} liveTime={liveTime} magnetopauseDistance={magnetopauseDistance} stormForecast={stormForecast} />
      <HudSidePanel data={data} viewMode={viewMode} setViewMode={setViewMode} showMagnetosphere={showMagnetosphere} setShowMagnetosphere={setShowMagnetosphere} magnetopauseDistance={magnetopauseDistance} stormForecast={stormForecast} />
      <HudBottomBar data={data} />
    </div>
  );
};

export default Globe;
