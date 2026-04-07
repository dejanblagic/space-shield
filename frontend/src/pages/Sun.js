import React, { useState, useEffect, useRef, useMemo, useCallback, Suspense } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Stars } from '@react-three/drei';
import * as THREE from 'three';
import axios from 'axios';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';

/* ================================================================== */
/*  Geometry: Carrington longitude (deg) + heliographic latitude      */
/*  Matches shader: lon = atan(x,z), lat = asin(y) on unit sphere.    */
/* ================================================================== */

function carringtonLatLonToDirection(latDeg, carrLonDeg) {
  const φ = (latDeg * Math.PI) / 180;
  const λ = (((carrLonDeg % 360) + 360) % 360 * Math.PI) / 180;
  const c = Math.cos(φ);
  return new THREE.Vector3(c * Math.cos(λ), Math.sin(φ), c * Math.sin(λ)).normalize();
}

/* ================================================================== */
/*  NOAA solar_regions.json (supports lowercase SWPC schema)          */
/* ================================================================== */

function normalizeNoaaRegion(r) {
  const id = r.region ?? r.Region;
  if (id == null) return null;
  const lat = r.latitude ?? r.Latitude;
  const carr = r.carrington_longitude ?? r.old_carrington_longitude ?? r.CarringtonLongitude;
  if (lat == null || carr == null) return null;
  return {
    id: String(id),
    latitude: Number(lat),
    carringtonLongitude: Number(carr),
    area: Number(r.area ?? r.Area ?? 0) || 0,
    magClass: String(r.mag_class ?? r.MagClass ?? '—'),
    spots: Number(r.number_spots ?? r.NumberOfSunspots ?? 0) || 0,
  };
}

function regionsByArKey(list) {
  const m = new Map();
  for (const raw of list || []) {
    const n = normalizeNoaaRegion(raw);
    if (n) m.set(n.id, n);
  }
  return m;
}

function enrichFlares(flares, byAr) {
  if (!Array.isArray(flares)) return [];
  return flares.map((f) => {
    const digits = String(f.activeRegion ?? '').replace(/\D/g, '');
    const rg = digits ? byAr.get(digits) : null;
    return {
      ...f,
      latitude: rg?.latitude,
      carringtonLongitude: rg?.carringtonLongitude,
      hasPosition: !!rg,
    };
  });
}

function cmeSeverity(speed) {
  const s = Number(speed) || 0;
  if (s >= 900) return { label: 'FAST', color: new THREE.Color('#ff2200') };
  if (s >= 500) return { label: 'MED', color: new THREE.Color('#ff7700') };
  return { label: 'SLOW', color: new THREE.Color('#ffcc44') };
}

/** NOAA-style helio longitude (E+, W−) → Carrington longitude on synoptic map (uses L0). */
function helioLonToCarrington(l0Deg, helioLonDeg) {
  if (l0Deg == null || helioLonDeg == null) return null;
  const v = l0Deg - helioLonDeg;
  return ((v % 360) + 360) % 360;
}

/* ================================================================== */
/*  GONG synoptic sphere — fiery magnetogram + Earth/far terminator   */
/*  Samples magnetogram in Carrington × sin(lat) space from normal.   */
/* ================================================================== */

const gongSunVert = `
  varying vec3 vNormal;
  varying vec3 vViewNormal;
  varying vec3 vPosition;
  varying vec3 vWorldPos;
  void main() {
    vNormal = normalize(normal);
    vViewNormal = normalize(normalMatrix * normal);
    vPosition = position;
    vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const gongSunFrag = `
  uniform sampler2D uMag;
  uniform float uTime;
  uniform float uL0;
  uniform float uLonPhase;

  varying vec3 vNormal;
  varying vec3 vViewNormal;
  varying vec3 vPosition;
  varying vec3 vWorldPos;

  /* ---- noise ---- */
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float hash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }

  float n2(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
               mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
  }

  float n3(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float n00 = mix(hash3(i), hash3(i + vec3(1,0,0)), f.x);
    float n01 = mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x);
    float n10 = mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x);
    float n11 = mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x);
    return mix(mix(n00, n01, f.y), mix(n10, n11, f.y), f.z);
  }

  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int k = 0; k < 6; k++) { v += a * n2(p); p *= 2.03; a *= 0.48; }
    return v;
  }

  float fbm3(vec3 p) {
    float v = 0.0, a = 0.5;
    for (int k = 0; k < 5; k++) { v += a * n3(p); p *= 2.07; a *= 0.46; }
    return v;
  }

  /* ---- granulation cells (Voronoi-like) ---- */
  float cellNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    float md = 1.0;
    for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++) {
      vec2 nb = vec2(float(x), float(y));
      vec2 pt = nb + vec2(hash(i + nb), hash(i + nb + vec2(57.0, 113.0))) - f;
      md = min(md, dot(pt, pt));
    }
    return sqrt(md);
  }

  void main() {
    vec3 n = normalize(vNormal);
    float lat = asin(clamp(n.y, -1.0, 1.0));
    float lon = atan(n.x, n.z);
    float uM = fract(lon / (2.0 * 3.14159265) + 0.5 + uLonPhase);
    float vM = 0.5 - 0.5 * sin(lat);

    /* ---- magnetogram sampling (clean image from backend) ---- */
    vec3 raw = texture2D(uMag, vec2(uM, vM)).rgb;
    float L = clamp(dot(raw, vec3(0.299, 0.587, 0.114)), 0.1, 0.9);
    /* gentle S-curve: mostly quiet sun, subtle modulation */
    float centered = (L - 0.5) * 2.0;
    float mag = sign(centered) * pow(abs(centered), 0.5) * 0.7;

    /* ---- realistic solar palette (photosphere) ---- */
    vec3 umbraCol  = vec3(0.35, 0.08, 0.01);   /* sunspot umbra — very dark */
    vec3 penumbra  = vec3(0.65, 0.28, 0.06);   /* penumbra ring */
    vec3 quietCol  = vec3(0.95, 0.55, 0.12);   /* quiet sun (deep orange) */
    vec3 networkCol= vec3(1.0, 0.65, 0.20);    /* chromospheric network */
    vec3 faculae   = vec3(1.0, 0.70, 0.26);    /* faculae — warm orange-yellow */

    /* build up color from quiet sun baseline */
    vec3 plasma = quietCol;

    /* dark features: sunspots (strong negative magnetic field) */
    float darkStrength = smoothstep(0.12, 0.6, abs(mag)) * step(0.0, -mag);
    plasma = mix(plasma, penumbra, darkStrength * 0.5);
    plasma = mix(plasma, umbraCol, smoothstep(0.4, 0.85, abs(mag)) * step(0.0, -mag));

    /* bright features: faculae (positive field, subtle) */
    plasma = mix(plasma, networkCol, smoothstep(0.0, 0.2, mag) * 0.35);
    plasma = mix(plasma, faculae, smoothstep(0.2, 0.55, mag) * 0.5);

    /* ---- polar fade: reduce texture influence near poles (bad data / distortion) ---- */
    float polarFade = smoothstep(1.2, 0.7, abs(lat));
    plasma = mix(quietCol, plasma, polarFade);

    /* ---- granulation pattern (fine solar cells) ---- */
    float slowT = uTime * 0.004;
    vec2 granUV = vec2(uM * 200.0, vM * 150.0);
    float gran = cellNoise(granUV + slowT * 0.2);
    float granDetail = cellNoise(granUV * 1.8 + slowT * 0.15);
    float granPattern = smoothstep(0.0, 0.15, gran) * 0.96 + 0.04;
    granPattern *= 0.94 + 0.06 * smoothstep(0.0, 0.13, granDetail);
    plasma *= mix(0.93, 1.0, granPattern);

    /* intergranular lanes — subtle darker boundaries */
    float lane = 1.0 - smoothstep(0.015, 0.05, gran);
    plasma *= 1.0 - lane * 0.08;

    /* ---- convective turbulence (dominant procedural surface detail) ---- */
    vec3 turbP = vec3(uM * 6.0 + slowT, vM * 7.0, slowT * 0.3);
    float turb = fbm3(turbP) * 0.18;
    float turb2 = fbm3(turbP * 2.5 + 5.0) * 0.10;
    float turb3 = fbm3(turbP * 0.5 + 12.0) * 0.08; /* large-scale flow */
    plasma += vec3(turb * 0.6, turb * 0.25, turb * 0.04);
    plasma += vec3(turb2 * 0.4, turb2 * 0.2, turb2 * 0.03);
    /* large-scale warm/cool regions */
    plasma *= 0.92 + turb3 * 1.5;

    /* ---- supergranulation (large-scale brightness variations) ---- */
    float superGran = fbm(vec2(uM * 10.0 + slowT * 0.15, vM * 8.0)) * 0.10;
    plasma *= 0.95 + superGran;

    /* ---- realistic limb darkening (solar physics model) ---- */
    vec3 viewDir = normalize(-vWorldPos + cameraPosition);
    float mu_limb = max(dot(n, viewDir), 0.0);
    /* Quadratic limb darkening: I/I0 = 1 - u*(1-mu) - v*(1-mu)^2 */
    float u_ld = 0.55, v_ld = 0.20;
    float limbDark = 1.0 - u_ld * (1.0 - mu_limb) - v_ld * pow(1.0 - mu_limb, 2.0);
    /* Wavelength-dependent: redder at limb */
    vec3 limbColor = vec3(
      1.0 - 0.45 * (1.0 - mu_limb),
      1.0 - 0.60 * (1.0 - mu_limb),
      1.0 - 0.78 * (1.0 - mu_limb)
    );
    plasma *= limbDark * limbColor;

    /* ---- earth-facing / terminator ---- */
    float mu = cos(lat) * cos(lon - uL0);
    float earthFacing = smoothstep(-0.08, 0.15, mu);
    plasma *= mix(0.85, 1.05, earthFacing);

    float termBand = exp(-pow(mu / 0.06, 2.0));
    vec3 termGlow = vec3(1.0, 0.72, 0.28) * termBand * 0.6;

    /* ---- rim glow (chromosphere hint) ---- */
    float rim = 1.0 - mu_limb;
    float rimGlow = pow(rim, 3.5);
    vec3 chromoColor = vec3(1.0, 0.25, 0.08);
    plasma += chromoColor * rimGlow * 0.45;

    /* ---- brightness, contrast and clamp ---- */
    plasma = pow(plasma, vec3(0.95));
    plasma *= 1.05;
    /* prevent any pure white — keep everything solar-toned */
    plasma = min(plasma, vec3(1.0, 0.88, 0.6));

    gl_FragColor = vec4(plasma + termGlow, 1.0);
  }
`;

/*  Magnetic loop / plasma glow shader for active regions                */
const arGlowVert = `
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vPos;
  void main() {
    vUv = uv;
    vN = normalize(normalMatrix * normal);
    vPos = (modelViewMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const arGlowFrag = `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uArea;

  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vPos;

  float hash(float x) { return fract(sin(x) * 43758.5453); }
  float n2(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(dot(i, vec2(1.0, 57.0)));
    float b = hash(dot(i + vec2(1,0), vec2(1.0, 57.0)));
    float c = hash(dot(i + vec2(0,1), vec2(1.0, 57.0)));
    float d = hash(dot(i + vec2(1,1), vec2(1.0, 57.0)));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    vec3 viewDir = normalize(-vPos);
    float facing = max(dot(viewDir, vN), 0.0);

    /* hot-spot radial falloff from center of patch */
    vec2 centered = vUv - 0.5;
    float dist = length(centered);
    float spot = 1.0 - smoothstep(0.0, 0.45, dist);
    spot = pow(spot, 1.5);

    /* pulsating plasma */
    float pulse = 0.85 + 0.15 * sin(uTime * 3.0 + dist * 12.0);
    float flicker = 0.9 + 0.1 * n2(vec2(uTime * 2.0, dist * 8.0));

    /* magnetic field turbulence */
    float turb = n2(vec2(vUv.x * 15.0 + uTime * 0.5, vUv.y * 15.0 - uTime * 0.3)) * 0.3;
    turb += n2(vec2(vUv.x * 30.0 - uTime * 0.7, vUv.y * 30.0 + uTime * 0.2)) * 0.15;

    /* hot core (white-yellow) to edge (color) gradient */
    vec3 hotCore = vec3(1.0, 0.95, 0.8);
    vec3 col = mix(uColor, hotCore, spot * 0.6);
    col += vec3(turb * 0.4, turb * 0.2, turb * 0.05);

    float intensity = spot * pulse * flicker * uIntensity * (0.7 + turb);
    float alpha = intensity * facing * 0.85;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col * (0.8 + 0.2 * pulse), alpha);
  }
`;

/* ================================================================== */
/*  Sun body mesh                                                       */
/* ================================================================== */

function GongSynopticSun({ l0Radians }) {
  const meshRef = useRef();
  const [magTex, setMagTex] = useState(null);
  const uniforms = useRef({
    uMag: { value: null },
    uTime: { value: 0 },
    uL0: { value: 0 },
    uLonPhase: { value: 0 },
  });

  const fetchMap = useCallback(async () => {
    try {
      const url = `${API_BASE_URL}/dashboard/gong-synoptic`;
      const loader = new THREE.TextureLoader();
      loader.crossOrigin = 'anonymous';
      const tex = await new Promise((resolve, reject) => {
        loader.load(url, resolve, undefined, reject);
      });
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.generateMipmaps = true;
      setMagTex((prev) => {
        if (prev) prev.dispose();
        uniforms.current.uMag.value = tex;
        return tex;
      });
    } catch (e) {
      console.warn('GONG synoptic load failed:', e.message || e);
    }
  }, []);

  useEffect(() => {
    fetchMap();
    const id = setInterval(fetchMap, 40 * 60 * 1000);
    return () => clearInterval(id);
  }, [fetchMap]);

  useEffect(() => {
    uniforms.current.uL0.value = l0Radians;
  }, [l0Radians]);

  useFrame(({ clock }) => {
    uniforms.current.uTime.value = clock.getElapsedTime();
    if (meshRef.current) meshRef.current.rotation.y += 0.00012;
  });

  return (
    <mesh ref={meshRef}>
      <sphereGeometry args={[1, 96, 96]} />
      {magTex ? (
        <shaderMaterial
          vertexShader={gongSunVert}
          fragmentShader={gongSunFrag}
          uniforms={uniforms.current}
        />
      ) : (
        <meshBasicMaterial color="#1a0a04" />
      )}
    </mesh>
  );
}

/* ================================================================== */
/*  Corona shells (additive)                                            */
/* ================================================================== */

const coronaVert = `
  varying vec3 vN;
  varying vec3 vPos;
  varying vec3 vLocalNormal;
  varying vec3 vLocalPos;
  void main() {
    vN = normalize(normalMatrix * normal);
    vPos = (modelViewMatrix * vec4(position, 1.0)).xyz;
    vLocalNormal = normalize(normal);
    vLocalPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const coronaFrag = `
  uniform float uTime;
  uniform float uRadius;
  uniform float uPower;
  uniform float uOpacity;
  uniform vec3 uInnerColor;
  uniform vec3 uOuterColor;
  varying vec3 vN;
  varying vec3 vPos;
  varying vec3 vLocalNormal;
  varying vec3 vLocalPos;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n2(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
               mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
  }

  void main() {
    vec3 viewDir = normalize(-vPos);
    float rim = 1.0 - max(dot(viewDir, vN), 0.0);
    rim = pow(rim, uPower);

    /* streamer structure based on latitude */
    float lat = asin(clamp(vLocalNormal.y, -1.0, 1.0));
    float lon = atan(vLocalNormal.x, vLocalNormal.z);

    /* coronal streamers — brighter near equator and at certain longitudes */
    float streamer = 0.6 + 0.4 * cos(lat * 2.0);
    streamer *= 0.8 + 0.2 * sin(lon * 4.0 + uTime * 0.1);

    /* turbulent wisps */
    float wisp = n2(vec2(lon * 3.0 + uTime * 0.08, lat * 5.0 + uTime * 0.05)) * 0.3;
    wisp += n2(vec2(lon * 8.0 - uTime * 0.12, lat * 6.0)) * 0.15;

    float flicker = 0.92 + 0.08 * sin(uTime * 1.5 + rim * 6.0 + lon * 3.0);

    vec3 c = mix(uInnerColor, uOuterColor, rim);
    float alpha = rim * uOpacity * flicker * (streamer + wisp);
    gl_FragColor = vec4(c, alpha);
  }
`;

function FieryCorona() {
  const innerU = useRef({
    uTime: { value: 0 },
    uRadius: { value: 1.04 },
    uPower: { value: 2.5 },
    uOpacity: { value: 0.55 },
    uInnerColor: { value: new THREE.Color(1.0, 0.4, 0.08) },
    uOuterColor: { value: new THREE.Color(1.0, 0.75, 0.3) },
  });
  const midU = useRef({
    uTime: { value: 0 },
    uRadius: { value: 1.12 },
    uPower: { value: 2.0 },
    uOpacity: { value: 0.3 },
    uInnerColor: { value: new THREE.Color(1.0, 0.5, 0.12) },
    uOuterColor: { value: new THREE.Color(1.0, 0.85, 0.45) },
  });
  const outerU = useRef({
    uTime: { value: 0 },
    uRadius: { value: 1.25 },
    uPower: { value: 1.6 },
    uOpacity: { value: 0.12 },
    uInnerColor: { value: new THREE.Color(1.0, 0.6, 0.2) },
    uOuterColor: { value: new THREE.Color(1.0, 0.9, 0.6) },
  });

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    innerU.current.uTime.value = t;
    midU.current.uTime.value = t;
    outerU.current.uTime.value = t;
  });

  const coronaLayer = (uniforms, radius, segments) => (
    <mesh>
      <sphereGeometry args={[radius, segments, segments]} />
      <shaderMaterial
        vertexShader={coronaVert}
        fragmentShader={coronaFrag}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        side={THREE.BackSide}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  );

  return (
    <>
      {coronaLayer(innerU.current, 1.04, 64)}
      {coronaLayer(midU.current, 1.12, 48)}
      {coronaLayer(outerU.current, 1.25, 32)}
    </>
  );
}

/* ================================================================== */
/*  Active region: core + curtain shell                                 */
/* ================================================================== */

/* Magnetic loop arc geometry */
function createLoopGeometry(height, spread, segments) {
  const points = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const angle = t * Math.PI;
    const x = Math.cos(angle) * spread;
    const y = Math.sin(angle) * height;
    const z = (Math.random() - 0.5) * spread * 0.3;
    points.push(new THREE.Vector3(x, y, z));
  }
  return new THREE.BufferGeometry().setFromPoints(points);
}

function ActiveRegionOverlay({ region, visible, severityColor }) {
  const group = useRef();
  const dir = useMemo(
    () => carringtonLatLonToDirection(region.latitude, region.carringtonLongitude),
    [region.latitude, region.carringtonLongitude],
  );
  const pos = useMemo(() => dir.clone().multiplyScalar(1.005), [dir]);

  const sizeScale = Math.min(region.area / 300, 1.0);
  const baseSize = 0.025 + sizeScale * 0.035;

  const glowU = useRef({
    uTime: { value: 0 },
    uColor: { value: severityColor.clone() },
    uIntensity: { value: 0.7 + sizeScale * 0.5 },
    uArea: { value: region.area || 0 },
  });

  const loopGeometries = useMemo(() => {
    const loops = [];
    const count = region.area > 400 ? 4 : region.area > 150 ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const h = 0.03 + Math.random() * 0.04 * (1 + sizeScale);
      const s = 0.015 + Math.random() * 0.02;
      loops.push(createLoopGeometry(h, s, 20));
    }
    return loops;
  }, [region.area, sizeScale]);

  useEffect(() => {
    glowU.current.uColor.value.copy(severityColor);
  }, [severityColor]);

  useFrame(({ clock }) => {
    glowU.current.uTime.value = clock.getElapsedTime();
    if (!group.current || !visible) return;
    group.current.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  });

  if (!visible) return null;

  return (
    <group ref={group} position={pos}>
      {/* hot spot glow patch */}
      <mesh position={[0, 0.008, 0]}>
        <sphereGeometry args={[baseSize, 16, 16]} />
        <shaderMaterial
          vertexShader={arGlowVert}
          fragmentShader={arGlowFrag}
          uniforms={glowU.current}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* bright core */}
      <mesh position={[0, 0.006, 0]}>
        <sphereGeometry args={[baseSize * 0.25, 8, 8]} />
        <meshBasicMaterial color={new THREE.Color(1.0, 0.75, 0.4)} transparent opacity={0.35 + sizeScale * 0.15} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      {/* magnetic loop arcs */}
      {loopGeometries.map((geom, i) => (
        <primitive
          key={i}
          object={new THREE.Line(
            geom,
            new THREE.LineBasicMaterial({
              color: severityColor,
              transparent: true,
              opacity: 0.4 + sizeScale * 0.3,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          )}
          rotation={[0, (i * Math.PI) / loopGeometries.length, 0]}
        />
      ))}
    </group>
  );
}

/* ================================================================== */
/*  Flare burst — radial points                                         */
/* ================================================================== */

/* Flare eruption shader */
const flareVert = `
  attribute float aLife;
  attribute float aSpeed;
  varying float vLife;
  varying float vDist;
  uniform float uTime;
  uniform float uScale;

  void main() {
    vLife = aLife;
    vec3 p = position;
    /* animate particles outward along Y */
    float t = fract(uTime * aSpeed * 0.3 + aLife);
    p.y *= 0.3 + t * 1.2;
    p.xz *= 1.0 - t * 0.3; /* converge as they rise */
    vDist = t;
    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = uScale * (1.0 - t * 0.5) * (300.0 / -mvPos.z);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const flareFrag = `
  uniform vec3 uColor;
  varying float vLife;
  varying float vDist;

  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float soft = 1.0 - d * d;
    float fade = 1.0 - vDist;
    vec3 col = mix(vec3(1.0, 0.95, 0.85), uColor, vDist * 0.7);
    gl_FragColor = vec4(col, soft * fade * 0.9);
  }
`;

function FlareBurstOverlay({ flare, visible, color }) {
  const ref = useRef();
  const matRef = useRef();
  const dir = useMemo(() => {
    if (flare.latitude == null || flare.carringtonLongitude == null) return null;
    return carringtonLatLonToDirection(flare.latitude, flare.carringtonLongitude);
  }, [flare.latitude, flare.carringtonLongitude]);
  const base = useMemo(() => (dir ? dir.clone().multiplyScalar(1.01) : null), [dir]);

  const cls = String(flare.class || 'C').toUpperCase();
  const classScale = cls.startsWith('X') ? 1.4 : cls.startsWith('M') ? 1.0 : 0.6;

  const { positions, lifetimes, speeds } = useMemo(() => {
    const count = cls.startsWith('X') ? 60 : cls.startsWith('M') ? 40 : 24;
    const pos = new Float32Array(count * 3);
    const life = new Float32Array(count);
    const spd = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const rad = Math.random() * 0.02 * classScale;
      pos[i * 3] = Math.cos(ang) * rad;
      pos[i * 3 + 1] = Math.random() * 0.08 * classScale;
      pos[i * 3 + 2] = Math.sin(ang) * rad;
      life[i] = Math.random();
      spd[i] = 0.5 + Math.random() * 1.5;
    }
    return { positions: pos, lifetimes: life, speeds: spd };
  }, [cls, classScale]);

  const uniforms = useRef({
    uTime: { value: 0 },
    uScale: { value: 3.0 * classScale },
    uColor: { value: new THREE.Color(color) },
  });

  useFrame(({ clock }) => {
    if (!ref.current || !visible || !dir) return;
    uniforms.current.uTime.value = clock.getElapsedTime();
    ref.current.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  });

  if (!visible || !dir || !base) return null;

  return (
    <group ref={ref} position={base}>
      {/* bright flash at base */}
      <mesh>
        <sphereGeometry args={[0.015 * classScale, 8, 8]} />
        <meshBasicMaterial
          color={new THREE.Color(1, 0.9, 0.7)}
          transparent
          opacity={0.6}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      {/* eruption particles */}
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" count={positions.length / 3} array={positions} itemSize={3} />
          <bufferAttribute attach="attributes-aLife" count={lifetimes.length} array={lifetimes} itemSize={1} />
          <bufferAttribute attach="attributes-aSpeed" count={speeds.length} array={speeds} itemSize={1} />
        </bufferGeometry>
        <shaderMaterial
          ref={matRef}
          vertexShader={flareVert}
          fragmentShader={flareFrag}
          uniforms={uniforms.current}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </group>
  );
}

/* ================================================================== */
/*  CME cone                                                            */
/* ================================================================== */

/* CME expanding plasma shell shader */
const cmeVert = `
  varying vec3 vN;
  varying vec3 vPos;
  varying vec2 vUv;
  void main() {
    vN = normalize(normalMatrix * normal);
    vPos = (modelViewMatrix * vec4(position, 1.0)).xyz;
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const cmeFrag = `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uSpeed;
  varying vec3 vN;
  varying vec3 vPos;
  varying vec2 vUv;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n2(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
               mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
  }

  void main() {
    vec3 viewDir = normalize(-vPos);
    float facing = max(dot(viewDir, vN), 0.0);

    /* shell edge glow — brighter at edges (Fresnel) */
    float rim = 1.0 - facing;
    rim = pow(rim, 1.5);

    /* plasma turbulence on the shell */
    float speedNorm = uSpeed / 1500.0;
    float turbSpeed = 0.3 + speedNorm * 0.5;
    float turb = n2(vec2(vUv.x * 12.0 + uTime * turbSpeed, vUv.y * 8.0 - uTime * turbSpeed * 0.7)) * 0.5;
    turb += n2(vec2(vUv.x * 25.0 - uTime * turbSpeed * 1.3, vUv.y * 18.0)) * 0.25;

    /* expanding pulse */
    float pulse = 0.85 + 0.15 * sin(uTime * 2.0 + vUv.y * 6.0);

    /* leading edge brightness */
    float leading = smoothstep(0.3, 0.9, vUv.y);

    vec3 col = mix(uColor, vec3(1.0, 0.95, 0.85), rim * 0.4);
    col += vec3(turb * 0.3, turb * 0.15, turb * 0.05);

    float alpha = (rim * 0.5 + turb * 0.3 + leading * 0.15) * pulse * 0.55;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

function CmeConeOverlay({ cme, visible, color }) {
  const ref = useRef();
  const dir = useMemo(() => {
    if (cme.latitude == null || cme.carringtonLongitude == null) return null;
    return carringtonLatLonToDirection(cme.latitude, cme.carringtonLongitude);
  }, [cme.latitude, cme.carringtonLongitude]);
  const pos = useMemo(() => (dir ? dir.clone().multiplyScalar(1.02) : null), [dir]);

  const speed = cme.speed || 400;
  const h = 0.35 + Math.min(speed / 2000, 0.3);
  const r = 0.08 + Math.min((cme.halfAngle || 30) / 300, 0.07);

  const uniforms = useRef({
    uTime: { value: 0 },
    uColor: { value: color instanceof THREE.Color ? color.clone() : new THREE.Color(color) },
    uSpeed: { value: speed },
  });

  useFrame(({ clock }) => {
    if (!ref.current || !visible || !dir) return;
    uniforms.current.uTime.value = clock.getElapsedTime();
    ref.current.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    const t = clock.getElapsedTime();
    const breathe = 1 + 0.04 * Math.sin(t * 1.2) + 0.02 * Math.sin(t * 2.7);
    ref.current.scale.set(breathe, breathe, breathe);
  });

  if (!visible || !dir || !pos) return null;

  return (
    <group ref={ref} position={pos}>
      {/* main plasma shell cone */}
      <mesh>
        <coneGeometry args={[r, h, 16, 1, true]} />
        <shaderMaterial
          vertexShader={cmeVert}
          fragmentShader={cmeFrag}
          uniforms={uniforms.current}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* inner brighter core */}
      <mesh>
        <coneGeometry args={[r * 0.5, h * 0.7, 10, 1, true]} />
        <meshBasicMaterial
          color={new THREE.Color(1.0, 0.9, 0.6)}
          transparent
          opacity={0.12}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* base glow */}
      <mesh position={[0, -h * 0.02, 0]}>
        <sphereGeometry args={[r * 0.6, 8, 8]} />
        <meshBasicMaterial
          color={color instanceof THREE.Color ? color : new THREE.Color(color)}
          transparent
          opacity={0.25}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

/* ================================================================== */
/*  Scene                                                               */
/* ================================================================== */

function CameraRig() {
  const { camera } = useThree();
  useEffect(() => {
    camera.position.set(0, 0.25, 2.85);
    camera.lookAt(0, 0, 0);
  }, [camera]);
  return (
    <OrbitControls
      enableZoom
      enablePan={false}
      minDistance={1.55}
      maxDistance={5}
      autoRotate
      autoRotateSpeed={0.12}
      enableDamping
      dampingFactor={0.05}
    />
  );
}

function SunScene({
  l0Radians,
  regions,
  enrichedFlares,
  cmesWithCarrington,
  toggles,
}) {
  const arColors = useMemo(() => {
    const map = new Map();
    for (const r of regions) {
      const a = r.area || 0;
      let c = new THREE.Color('#ff9944');       /* small: warm orange */
      if (a > 700) c = new THREE.Color('#ff2200');  /* very large: intense red */
      else if (a > 400) c = new THREE.Color('#ff5500'); /* large: deep orange-red */
      else if (a > 150) c = new THREE.Color('#ffaa22'); /* medium: bright orange */
      map.set(r.id, c);
    }
    return map;
  }, [regions]);

  return (
    <>
      <ambientLight intensity={0.04} />
      <GongSynopticSun l0Radians={l0Radians} />
      <FieryCorona />
      {toggles.ar &&
        regions.slice(0, 24).map((r) => (
          <ActiveRegionOverlay key={`ar-${r.id}`} region={r} visible severityColor={arColors.get(r.id) || new THREE.Color('#66ccff')} />
        ))}
      {toggles.flares &&
        enrichedFlares
          .filter((f) => f.hasPosition)
          .slice(0, 12)
          .map((f, i) => {
            const cls = String(f.class || 'C').toUpperCase();
            const col = cls.startsWith('X') ? '#ff2222' : cls.startsWith('M') ? '#ff8800' : '#ffdd66';
            return <FlareBurstOverlay key={`flare-${i}-${f.peakTime}`} flare={f} visible color={col} />;
          })}
      {toggles.cmes &&
        cmesWithCarrington.slice(0, 8).map((c, i) => {
          const sev = cmeSeverity(c.speed);
          return <CmeConeOverlay key={c.id || i} cme={c} visible color={sev.color} />;
        })}
      <Stars radius={55} depth={45} count={2800} factor={3} saturation={0} fade speed={0.4} />
      <CameraRig />
    </>
  );
}

/* ================================================================== */
/*  HUD                                                                 */
/* ================================================================== */

function ToggleRow({ label, on, onToggle }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={`flex-1 rounded px-2 py-1.5 text-[9px] font-mono font-bold uppercase tracking-wider border transition ${
        on ? 'bg-amber-500/20 text-amber-200 border-amber-500/40' : 'bg-black/40 text-zinc-500 border-white/[0.08]'
      }`}
    >
      {label}
    </button>
  );
}

function SunInfoPanel() {
  const [open, setOpen] = useState(true);
  return (
    <div className="absolute left-4 top-24 z-10 max-w-sm pointer-events-auto">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="mb-2 rounded border border-white/[0.1] bg-black/70 px-2 py-1 text-[9px] font-mono uppercase tracking-wider text-zinc-400 hover:text-white"
      >
        {open ? 'Hide info' : '3D Sun — data info'}
      </button>
      {open && (
        <div className="rounded border border-amber-500/25 bg-black/80 backdrop-blur-md px-3 py-2.5 text-[10px] font-mono leading-relaxed text-zinc-300">
          <div className="text-amber-400/90 font-bold uppercase tracking-wide mb-1.5">3D Sun — GONG Synoptic Map (full sphere)</div>
          <ul className="list-disc pl-3.5 space-y-1 text-zinc-400">
            <li>Shows the entire solar surface using NSO/GONG magnetogram data compiled over the current Carrington rotation (~27 days).</li>
            <li>This is not a real-time photograph of the whole Sun. Active regions, flares and CMEs are overlaid in near real-time from NOAA/SWPC (and CME positions from NASA DONKI when available).</li>
            <li>
              Gold terminator band: approximate boundary between the Earth-facing hemisphere and the far side (Carrington L0 model).
            </li>
          </ul>
        </div>
      )}
    </div>
  );
}

function SidePanel({ regions, enrichedFlares, cmesWithCarrington, toggles, setToggles }) {
  const uniq = useMemo(() => regions.filter(Boolean), [regions]);

  return (
    <div className="absolute right-4 top-24 z-10 w-60 pointer-events-auto">
      <div className="rounded border border-white/[0.08] bg-black/75 backdrop-blur-md overflow-hidden">
        <div className="px-3 py-2 border-b border-white/[0.06] flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
          <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-white/70">Overlays</span>
        </div>
        <div className="p-3 space-y-2">
          <div className="flex gap-1">
            <ToggleRow label="AR" on={toggles.ar} onToggle={() => setToggles((t) => ({ ...t, ar: !t.ar }))} />
            <ToggleRow label="Flares" on={toggles.flares} onToggle={() => setToggles((t) => ({ ...t, flares: !t.flares }))} />
            <ToggleRow label="CME" on={toggles.cmes} onToggle={() => setToggles((t) => ({ ...t, cmes: !t.cmes }))} />
          </div>
          <div className="text-[9px] font-mono text-zinc-500 border-t border-white/[0.06] pt-2 space-y-1">
            <div>
              <span className="text-zinc-400">AR markers</span> — {uniq.length} (NOAA, Carrington lon/lat)
            </div>
            <div>
              <span className="text-zinc-400">Flares positioned</span> — {enrichedFlares.filter((f) => f.hasPosition).length} /{' '}
              {enrichedFlares.length} (via AR match)
            </div>
            <div>
              <span className="text-zinc-400">CME cones</span> — {cmesWithCarrington.length} (DONKI, 7 d, Carrington via L0)
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function TopBar({ data, liveTime, l0Deg }) {
  return (
    <div className="absolute top-0 left-0 right-0 z-10 pointer-events-none">
      <div className="flex items-center justify-between px-4 py-2 bg-black/60 backdrop-blur-md border-b border-white/[0.06]">
        <div className="flex items-center gap-4">
          <span className="text-[10px] font-mono uppercase tracking-widest text-amber-400">GONG synoptic</span>
          <span className="text-[9px] font-mono text-zinc-500">L0 ≈ {l0Deg != null ? `${l0Deg.toFixed(1)}°` : '—'}</span>
        </div>
        <span className="text-[10px] font-mono text-zinc-500">{liveTime}</span>
      </div>
      <div className="flex items-center gap-5 px-4 py-1.5 bg-black/40 border-b border-white/[0.04] overflow-x-auto">
        {data && (
          <>
            <span className="text-[10px] font-mono text-white/70">
              WIND <b className="text-white">{data.solarWindSpeed?.toFixed(0) ?? '—'}</b> km/s
            </span>
            <span className="text-[10px] font-mono text-white/70">
              KP <b className="text-white">{data.kIndex?.toFixed(1) ?? '—'}</b>
            </span>
            <span className="text-[10px] font-mono text-white/70">
              FLARES <b className="text-white">{data.solarFlares?.length ?? 0}</b>
            </span>
          </>
        )}
      </div>
    </div>
  );
}

/* ================================================================== */
/*  Page                                                                */
/* ================================================================== */

const Sun = () => {
  const [data, setData] = useState(null);
  const [rawRegions, setRawRegions] = useState([]);
  const [l0Rad, setL0Rad] = useState(0);
  const [l0Deg, setL0Deg] = useState(null);
  const [cmes, setCmes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [liveTime, setLiveTime] = useState('');
  const [toggles, setToggles] = useState({ ar: true, flares: true, cmes: true });

  const regions = useMemo(() => {
    const out = [];
    const seen = new Set();
    for (const r of rawRegions) {
      const n = normalizeNoaaRegion(r);
      if (n && !seen.has(n.id)) {
        seen.add(n.id);
        out.push(n);
      }
    }
    return out;
  }, [rawRegions]);

  const byAr = useMemo(() => regionsByArKey(rawRegions), [rawRegions]);

  const enrichedFlares = useMemo(() => enrichFlares(data?.solarFlares, byAr), [data?.solarFlares, byAr]);

  const cmesWithCarrington = useMemo(() => {
    if (l0Deg == null) return [];
    return (cmes || [])
      .map((c) => ({
        ...c,
        carringtonLongitude:
          c.latitude != null && c.longitude != null ? helioLonToCarrington(l0Deg, c.longitude) : null,
      }))
      .filter((c) => c.carringtonLongitude != null);
  }, [cmes, l0Deg]);

  const fetchAll = useCallback(async () => {
    try {
      const [dashRes, regRes, l0Res, cmeRes] = await Promise.all([
        axios.get(`${API_BASE_URL}/dashboard/current`),
        axios.get(`${API_BASE_URL}/dashboard/solar-regions`).catch(() => ({ data: [] })),
        axios.get(`${API_BASE_URL}/dashboard/solar-l0`).catch(() => ({ data: {} })),
        axios.get(`${API_BASE_URL}/dashboard/donki-cmes`).catch(() => ({ data: { items: [] } })),
      ]);
      setData(dashRes.data.data);
      setRawRegions(Array.isArray(regRes.data) ? regRes.data : []);
      if (typeof l0Res.data?.radians === 'number') {
        setL0Rad(l0Res.data.radians);
        if (typeof l0Res.data?.degrees === 'number') setL0Deg(l0Res.data.degrees);
        else setL0Deg((l0Res.data.radians * 180) / Math.PI);
      }
      setCmes(Array.isArray(cmeRes.data?.items) ? cmeRes.data.items : []);
      setError('');
    } catch (e) {
      console.error(e);
      setError('Failed to load Sun data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
    const id = setInterval(fetchAll, 120000);
    return () => clearInterval(id);
  }, [fetchAll]);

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
        }) + ' UTC',
      );
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-3.5rem)] bg-black">
        <div className="text-zinc-500 text-xs font-mono uppercase tracking-wider animate-pulse">Loading GONG synoptic…</div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-3.5rem)] bg-black">
        <div className="text-red-400 text-xs font-mono">{error}</div>
      </div>
    );
  }

  return (
    <div className="relative h-[calc(100vh-3.5rem)] bg-black overflow-hidden select-none">
      <Canvas
        gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
        dpr={[1, 2]}
        camera={{ fov: 45, near: 0.1, far: 100 }}
        style={{ background: '#000000' }}
      >
        <Suspense fallback={null}>
          <SunScene
            l0Radians={l0Rad}
            regions={regions}
            enrichedFlares={enrichedFlares}
            cmesWithCarrington={cmesWithCarrington}
            toggles={toggles}
          />
        </Suspense>
      </Canvas>
      <TopBar data={data} liveTime={liveTime} l0Deg={l0Deg} />
      <SunInfoPanel />
      <SidePanel
        regions={regions}
        enrichedFlares={enrichedFlares}
        cmesWithCarrington={cmesWithCarrington}
        toggles={toggles}
        setToggles={setToggles}
      />
    </div>
  );
};

export default Sun;
