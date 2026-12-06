import React, { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  magnetopauseStandoff,
  sharingAlpha,
  buildMagnetopauseBoundary,
  generateFieldLineGeometry,
} from './magnetosphere/magnetopauseGeometry';
import {
  fieldVertexShader,
  fieldFragmentShader,
  boundaryVertexShader,
  currentBoundaryFragmentShader,
  forecastBoundaryFragmentShader,
} from './magnetosphere/magnetosphereShaders';

export { magnetopauseStandoff };

export default function MagnetosphereFieldLines({
  solarWindSpeed = 400,
  solarWindDensity = 5,
  kIndex = 0,
  sunDir,
  stormForecast = null,
}) {
  const fieldMatRef = useRef();
  const curBoundMatRef = useRef();
  const fcstBoundMatRef = useRef();

  const dir = useMemo(() => sunDir || new THREE.Vector3(-1, 0, 0), [sunDir]);
  const alpha = sharingAlpha(kIndex);

  const R_mp = useMemo(
    () => magnetopauseStandoff(solarWindDensity, solarWindSpeed),
    [solarWindDensity, solarWindSpeed],
  );

  const fieldGeom = useMemo(
    () => generateFieldLineGeometry(dir, R_mp, kIndex),
    [dir, R_mp, kIndex],
  );

  const currentBoundaryGeom = useMemo(
    () => buildMagnetopauseBoundary(R_mp, alpha, dir),
    [R_mp, alpha, dir],
  );

  const forecastBoundaryGeom = useMemo(() => {
    if (!stormForecast) return null;
    const fR_mp = stormForecast.expectedR_mp || R_mp;
    const fKp = stormForecast.peakKp || 0;
    const fAlpha = sharingAlpha(fKp);
    return buildMagnetopauseBoundary(fR_mp, fAlpha, dir);
  }, [stormForecast, R_mp, dir]);

  const fieldUniforms = useMemo(() => ({
    uTime: { value: 0 },
    uKpNorm: { value: 0 },
  }), []);

  const curBoundUniforms = useMemo(() => ({
    uTime: { value: 0 },
  }), []);

  const fcstBoundUniforms = useMemo(() => ({
    uTime: { value: 0 },
    uUrgency: { value: 0 },
  }), []);

  useFrame((_, delta) => {
    if (fieldMatRef.current) {
      fieldMatRef.current.uniforms.uTime.value += delta;
      fieldMatRef.current.uniforms.uKpNorm.value = Math.min(kIndex / 9, 1);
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

      <lineSegments geometry={currentBoundaryGeom} frustumCulled={false}>
        <shaderMaterial
          ref={curBoundMatRef}
          {...sharedMat}
          fragmentShader={currentBoundaryFragmentShader}
          uniforms={curBoundUniforms}
        />
      </lineSegments>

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