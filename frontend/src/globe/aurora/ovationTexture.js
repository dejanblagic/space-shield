import * as THREE from 'three';

/**
 * Build a seamless intensity texture from OVATION coordinates.
 * Higher threshold + gentle blur to keep aurora confined to the real oval.
 */
export function buildOvationTexture(coordinates) {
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