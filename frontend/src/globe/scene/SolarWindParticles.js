import React, { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export default function SolarWindParticles({ speed = 400, count = 200, sunDir, showMagnetosphere = false }) {
  const ref = useRef();
  const tmpH = useRef(new THREE.Vector3());
  const e1 = useRef(new THREE.Vector3());
  const e2 = useRef(new THREE.Vector3());

  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    const d = sunDir.clone().normalize();
    const hp = tmpH.current;
    if (Math.abs(d.y) < 0.9) hp.set(0, 1, 0);
    else hp.set(1, 0, 0);
    const x1 = new THREE.Vector3().crossVectors(hp, d).normalize();
    const x2 = new THREE.Vector3().crossVectors(d, x1).normalize();
    const spread = showMagnetosphere ? 7.0 : 3.0;
    const dMin = showMagnetosphere ? 4.5 : 2.0;
    const dSpan = showMagnetosphere ? 17.5 : 6.5;
    for (let i = 0; i < count; i++) {
      const dist = dMin + Math.random() * dSpan;
      const u = (Math.random() - 0.5) * spread;
      const v = (Math.random() - 0.5) * spread;
      arr[i * 3]     = d.x * dist + x1.x * u + x2.x * v;
      arr[i * 3 + 1] = d.y * dist + x1.y * u + x2.y * v;
      arr[i * 3 + 2] = d.z * dist + x1.z * u + x2.z * v;
    }
    return arr;
  }, [count, sunDir, showMagnetosphere]);

  useFrame(() => {
    if (!ref.current) return;
    const pos = ref.current.geometry.attributes.position;
    const arr = pos.array;
    const nx = sunDir.x;
    const ny = sunDir.y;
    const nz = sunDir.z;
    const invLen = 1 / Math.max(Math.hypot(nx, ny, nz), 1e-6);
    const dlx = nx * invLen;
    const dly = ny * invLen;
    const dlz = nz * invLen;
    const speedMul = showMagnetosphere ? 0.042 : 0.028;
    const speedFactor = (Math.min(speed, 1000) / 400) * speedMul;
    const fx = -dlx * speedFactor;
    const fy = -dly * speedFactor;
    const fz = -dlz * speedFactor;

    const sp = showMagnetosphere ? 7.0 : 2.8;
    const dMin = showMagnetosphere ? 4.0 : 1.9;
    const dSpan = showMagnetosphere ? 18.0 : 5.2;

    const hp = tmpH.current;
    if (Math.abs(dly) < 0.9) hp.set(0, 1, 0);
    else hp.set(1, 0, 0);
    e1.current.crossVectors(hp, sunDir).normalize();
    e2.current.crossVectors(sunDir, e1.current).normalize();
    const e1x = e1.current.x, e1y = e1.current.y, e1z = e1.current.z;
    const e2x = e2.current.x, e2y = e2.current.y, e2z = e2.current.z;

    for (let i = 0; i < count; i++) {
      let x = arr[i * 3] + fx;
      let y = arr[i * 3 + 1] + fy;
      let z = arr[i * 3 + 2] + fz;
      const dist = Math.hypot(x, y, z);
      const sunward = x * dlx + y * dly + z * dlz;
      const tooFarSun = showMagnetosphere && sunward > 26;
      if (dist < 1.08 || sunward < -0.25 || tooFarSun) {
        const dist0 = dMin + Math.random() * dSpan;
        const u = (Math.random() - 0.5) * sp;
        const v = (Math.random() - 0.5) * sp;
        x = dlx * dist0 + e1x * u + e2x * v;
        y = dly * dist0 + e1y * u + e2y * v;
        z = dlz * dist0 + e1z * u + e2z * v;
      }
      arr[i * 3] = x;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = z;
    }
    pos.needsUpdate = true;
  });

  return (
    <points ref={ref} frustumCulled={false}>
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
        size={showMagnetosphere ? 0.026 : 0.016}
        transparent
        opacity={showMagnetosphere ? 0.72 : 0.6}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        sizeAttenuation
      />
    </points>
  );
}