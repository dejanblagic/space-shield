import React, { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Stars } from '@react-three/drei';
import MagnetosphereFieldLines from '../../components/MagnetosphereFieldLines';
import { computeSunDir } from '../utils/sun';
import Earth from '../earth/Earth';
import SolarWindParticles from './SolarWindParticles';
import CameraController from './CameraController';

export default function GlobeScene({ data, viewMode, showMagnetosphere, stormForecast }) {
  const kIndex = data?.kIndex || 0;
  const windSpeed = data?.solarWindSpeed || 400;
  const sunDir = useMemo(() => computeSunDir(new Date()), []);

  useFrame(() => {
    sunDir.copy(computeSunDir(new Date()));
  });

  return (
    <>
      <ambientLight intensity={0.15} />
      <directionalLight position={sunDir.clone().multiplyScalar(6)} intensity={0.4} color="#ffe0b2" />

      <Earth kIndex={kIndex} viewMode={viewMode} />

      {/* Solar wind particles */}
      <SolarWindParticles
        key={showMagnetosphere ? 'mag-sw' : 'glob-sw'}
        speed={windSpeed}
        count={
          showMagnetosphere
            ? Math.min(Math.floor(windSpeed / 2) + 280, 720)
            : Math.min(Math.floor(windSpeed / 2), 400)
        }
        sunDir={sunDir}
        showMagnetosphere={showMagnetosphere}
      />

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