import React, { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';

export default function CameraController({ showMagnetosphere }) {
  const { camera } = useThree();
  useEffect(() => {
    // Start from a tilted (~45°) angle so auroral ovals are visible immediately.
    camera.position.set(0.8, 2.0, 1.9);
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