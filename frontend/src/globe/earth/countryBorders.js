import React, { useState, useEffect } from 'react';
import * as THREE from 'three';
import { latLngToVec3 } from '../utils/geo';

export default function CountryBorders({ color = "#334455", opacity = 0.7 }) {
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