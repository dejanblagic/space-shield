import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import axios from 'axios';
import { API_BASE_URL } from '../../config';
import { computeSunDir } from '../utils/sun';
import { buildOvationTexture } from './ovationTexture';
import {
  auroraVertexShader,
  auroraFragmentShader,
  auroraForecastFragmentShader,
} from './auroraShaders';

export default function AuroraOverlay({ kIndex = 0, viewMode = 'curtains' }) {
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