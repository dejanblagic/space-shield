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
  void main() {
    vNormal = normalize(normal);
    vViewNormal = normalize(normalMatrix * normal);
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

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n2(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
               mix(hash(i + vec2(0,1)), hash(i + vec2(1,1))), f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int k = 0; k < 4; k++) { v += a * n2(p); p *= 2.1; a *= 0.5; }
    return v;
  }

  void main() {
    vec3 n = normalize(vNormal);
    float lat = asin(clamp(n.y, -1.0, 1.0));
    float lon = atan(n.x, n.z);
    float uM = fract(lon / (2.0 * 3.14159265) + 0.5 + uLonPhase);
    float vM = 0.5 - 0.5 * sin(lat);

    vec3 raw = texture2D(uMag, vec2(uM, vM)).rgb;
    float L = dot(raw, vec3(0.299, 0.587, 0.114));
    float mag = (L - 0.5) * 2.2;

    vec3 coolCol = vec3(0.04, 0.06, 0.18);
    vec3 midCol  = vec3(0.95, 0.35, 0.05);
    vec3 hotCol  = vec3(1.0, 0.92, 0.35);
    vec3 plasma = mix(coolCol, midCol, smoothstep(-0.45, 0.15, mag));
    plasma = mix(plasma, hotCol, smoothstep(0.1, 0.55, mag));

    vec2 turbUV = vec2(uM * 6.0 + uTime * 0.02, vM * 8.0 - uTime * 0.015);
    float turb = fbm(turbUV) * 0.22 + fbm(turbUV * 2.3 + 3.1) * 0.12;
    plasma += vec3(turb * 0.9, turb * 0.35, turb * 0.08);

    float mu = cos(lat) * cos(lon - uL0);
    float earthFacing = smoothstep(-0.08, 0.12, mu);
    plasma *= mix(0.72, 1.08, earthFacing);

    float termBand = exp(-pow(mu / 0.055, 2.0));
    vec3 termGlow = vec3(1.0, 0.72, 0.28) * termBand * 0.95;
    float softFar = smoothstep(-0.2, 0.25, -mu) * 0.18;
    plasma *= (1.0 - softFar);

    float rim = 1.0 - max(dot(normalize(-vec3(0.0, 0.0, 1.0)), vViewNormal), 0.0);
    rim = pow(rim, 2.4);
    plasma += vec3(1.0, 0.4, 0.1) * rim * 0.35;

    gl_FragColor = vec4(plasma + termGlow, 1.0);
  }
`;

/*  Vertical “curtain” streaks (aurora-style) on a small shell at AR     */
const arCurtainVert = `
  varying vec2 vUv;
  varying vec3 vN;
  void main() {
    vUv = uv;
    vN = normalize(normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const arCurtainFrag = `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uIntensity;

  varying vec2 vUv;
  varying vec3 vN;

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
    float u = vUv.x;
    float curtain = 0.0;
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      float phase = u * 20.0 + uTime * (0.35 + fi * 0.07) + fi * 2.7;
      curtain += n2(vec2(phase, vUv.y * 4.0 + uTime * 0.1)) * (0.55 - fi * 0.08);
    }
    curtain = pow(max(curtain, 0.0), 1.4) * uIntensity;
    float limb = 0.35 + 0.65 * max(vN.z, 0.0);
    float a = curtain * limb * 0.75;
    if (a < 0.02) discard;
    gl_FragColor = vec4(uColor, a);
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
  void main() {
    vN = normalize(normalMatrix * normal);
    vPos = (modelViewMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const coronaFrag = `
  uniform float uTime;
  varying vec3 vN;
  varying vec3 vPos;
  void main() {
    vec3 viewDir = normalize(-vPos);
    float rim = 1.0 - max(dot(viewDir, vN), 0.0);
    rim = pow(rim, 2.0);
    float flicker = 0.9 + 0.1 * sin(uTime * 2.0 + rim * 8.0);
    vec3 c = mix(vec3(1.0, 0.35, 0.05), vec3(1.0, 0.85, 0.4), rim);
    gl_FragColor = vec4(c, rim * 0.5 * flicker);
  }
`;

function FieryCorona() {
  const u = useRef({ uTime: { value: 0 } });
  useFrame(({ clock }) => {
    u.current.uTime.value = clock.getElapsedTime();
  });
  return (
    <>
      <mesh>
        <sphereGeometry args={[1.06, 48, 48]} />
        <shaderMaterial
          vertexShader={coronaVert}
          fragmentShader={coronaFrag}
          uniforms={u.current}
          transparent
          depthWrite={false}
          side={THREE.BackSide}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </>
  );
}

/* ================================================================== */
/*  Active region: core + curtain shell                                 */
/* ================================================================== */

function ActiveRegionOverlay({ region, visible, severityColor }) {
  const group = useRef();
  const dir = useMemo(
    () => carringtonLatLonToDirection(region.latitude, region.carringtonLongitude),
    [region.latitude, region.carringtonLongitude],
  );
  const pos = useMemo(() => dir.clone().multiplyScalar(1.018), [dir]);
  const curtainU = useRef({
    uTime: { value: 0 },
    uColor: { value: severityColor.clone() },
    uIntensity: { value: 0.85 + Math.min(region.area / 200, 0.5) },
  });

  useEffect(() => {
    curtainU.current.uColor.value.copy(severityColor);
  }, [severityColor]);

  useFrame(({ clock }) => {
    curtainU.current.uTime.value = clock.getElapsedTime();
    if (!group.current || !visible) return;
    group.current.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  });

  if (!visible) return null;

  return (
    <group ref={group} position={pos}>
      <mesh position={[0, 0.012, 0]}>
        <sphereGeometry args={[0.022 + Math.min(region.area / 1200, 0.02), 10, 10]} />
        <meshBasicMaterial color={severityColor} transparent opacity={0.95} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0.028, 0]}>
        <sphereGeometry args={[0.055, 12, 8]} />
        <shaderMaterial
          vertexShader={arCurtainVert}
          fragmentShader={arCurtainFrag}
          uniforms={curtainU.current}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

/* ================================================================== */
/*  Flare burst — radial points                                         */
/* ================================================================== */

function FlareBurstOverlay({ flare, visible, color }) {
  const ref = useRef();
  const dir = useMemo(() => {
    if (flare.latitude == null || flare.carringtonLongitude == null) return null;
    return carringtonLatLonToDirection(flare.latitude, flare.carringtonLongitude);
  }, [flare.latitude, flare.carringtonLongitude]);
  const base = useMemo(() => (dir ? dir.clone().multiplyScalar(1.02) : null), [dir]);

  const positions = useMemo(() => {
    const arr = new Float32Array(24 * 3);
    for (let i = 0; i < 24; i++) {
      const t = i / 24;
      const ang = t * Math.PI * 2;
      arr[i * 3] = Math.cos(ang) * 0.04;
      arr[i * 3 + 1] = t * 0.12;
      arr[i * 3 + 2] = Math.sin(ang) * 0.04;
    }
    return arr;
  }, []);

  useFrame(({ clock }) => {
    if (!ref.current || !visible || !dir || !base) return;
    const t = clock.getElapsedTime();
    ref.current.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const s = 1 + 0.35 * Math.sin(t * 5);
    ref.current.scale.setScalar(s);
  });

  if (!visible || !dir || !base) return null;

  const cls = String(flare.class || 'C').toUpperCase();
  const pulse = cls.startsWith('X') ? 1.2 : cls.startsWith('M') ? 0.9 : 0.55;

  return (
    <group ref={ref} position={base}>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" count={24} array={positions} itemSize={3} />
        </bufferGeometry>
        <pointsMaterial color={color} size={0.028 * pulse} transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} sizeAttenuation />
      </points>
    </group>
  );
}

/* ================================================================== */
/*  CME cone                                                            */
/* ================================================================== */

function CmeConeOverlay({ cme, visible, color }) {
  const ref = useRef();
  const dir = useMemo(() => {
    if (cme.latitude == null || cme.carringtonLongitude == null) return null;
    return carringtonLatLonToDirection(cme.latitude, cme.carringtonLongitude);
  }, [cme.latitude, cme.carringtonLongitude]);
  const pos = useMemo(() => (dir ? dir.clone().multiplyScalar(1.01) : null), [dir]);

  const h = 0.32 + Math.min((cme.speed || 400) / 2500, 0.2);
  const r = 0.06 + Math.min((cme.halfAngle || 30) / 400, 0.05);

  useFrame(({ clock }) => {
    if (!ref.current || !visible || !dir) return;
    ref.current.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    const wobble = 1 + 0.03 * Math.sin(clock.getElapsedTime() * 1.5);
    ref.current.scale.set(wobble, wobble, wobble);
  });

  if (!visible || !dir || !pos) return null;

  return (
    <mesh ref={ref} position={pos}>
      <coneGeometry args={[r, h, 10, 1, true]} />
      <meshBasicMaterial color={color} transparent opacity={0.22} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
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
      let c = new THREE.Color('#44ccff');
      if (a > 700) c = new THREE.Color('#ff4422');
      else if (a > 400) c = new THREE.Color('#ff8822');
      else if (a > 150) c = new THREE.Color('#ffcc44');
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
