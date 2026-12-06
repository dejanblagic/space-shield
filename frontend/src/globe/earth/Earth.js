import React, { useRef, useEffect } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { computeSunDir } from '../utils/sun';
import AuroraOverlay from '../aurora/AuroraOverlay';
import CountryBorders from './countryBorders';
import {
  atmVertexShader,
  atmFragmentShader,
  earthVertexShader,
  earthFragmentShader,
  earthBWFragmentShader,
  ATMOSPHERE_LIMB_COLOR,
  ATMOSPHERE_LIMB_INTENSITY,
} from './earthShaders';

export default function Earth({ kIndex, viewMode }) {
  const groupRef = useRef();
  const atmUniforms = useRef({
    uGlowColor: { value: new THREE.Color(ATMOSPHERE_LIMB_COLOR) },
    uIntensity: { value: ATMOSPHERE_LIMB_INTENSITY },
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
    atmUniforms.current.uGlowColor.value.set(ATMOSPHERE_LIMB_COLOR);
    atmUniforms.current.uIntensity.value = ATMOSPHERE_LIMB_INTENSITY;
  }, []);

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