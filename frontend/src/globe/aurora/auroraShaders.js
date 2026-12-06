export const auroraVertexShader = `
  varying vec2 vUv;
  varying vec3 vViewNormal;
  varying vec3 vLocalNormal;

  void main() {
    vUv          = uv;
    vViewNormal  = normalize(normalMatrix * normal);
    vLocalNormal = normalize(normal);
    gl_Position  = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const auroraFragmentShader = `
  uniform sampler2D uAuroraMap;
  uniform float     uTime;
  uniform vec3      uSunDir;
  uniform float     uKpIndex;

  varying vec2 vUv;
  varying vec3 vViewNormal;
  varying vec3 vLocalNormal;

  float hash(float n) { return fract(sin(n) * 43758.5453); }
  float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash2(i),            hash2(i + vec2(1,0)), f.x),
      mix(hash2(i+vec2(0,1)), hash2(i + vec2(1,1)), f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.1; a *= 0.5; }
    return v;
  }

  void main() {
    float raw = texture2D(uAuroraMap, vUv).r;
    if (raw < 0.02) { gl_FragColor = vec4(0.0); return; }

    /* ── Latitude-based auroral oval (Kp + OVATION intensity) ──── */
    float latDeg = 90.0 - vUv.y * 180.0;
    float absLat = abs(latDeg);
    float kpN    = clamp(uKpIndex / 9.0, 0.0, 1.0);
    /* Quieter conditions: mostly >64°; severe Kp9: oval toward ~50° (NOAA-like, not mid-lat soup) */
    float latLowBase = mix(64.0, 50.0, kpN);
    float bandW      = 12.0;
    /* Strong map signal (~>50% "probability"): pull equatorward edge poleward so curtains match forecast scale */
    float tighten    = smoothstep(0.5, 1.0, raw) * 6.0;
    float lat0       = latLowBase + tighten;
    float latMask    = smoothstep(lat0, lat0 + bandW, absLat);
    raw *= latMask;
    if (raw < 0.02) { gl_FragColor = vec4(0.0); return; }

    /* Suppress very faint equatorward fringe (same idea as forecast alpha curve) */
    raw *= smoothstep(0.05, 0.30, raw);
    if (raw < 0.02) { gl_FragColor = vec4(0.0); return; }

    /* ── Day/night fading ──────────────────────────────────────── */
    float sunDot   = dot(vLocalNormal, uSunDir);
    float nightFade = smoothstep(0.15, -0.3, sunDot);
    nightFade = max(nightFade, 0.04);
    raw *= nightFade;
    if (raw < 0.015) { gl_FragColor = vec4(0.0); return; }

    /* ── Animated curtain structure ────────────────────────────── */
    float u = vUv.x, t = uTime;

    float sway  = sin(u * 25.0 + t * 0.4) * 0.5 + 0.5;
    sway       += sin(u * 11.0 - t * 0.25 + 1.2) * 0.3;
    sway        = clamp(sway / 1.3, 0.0, 1.0);

    float ray   = fbm(vec2(u * 80.0 + t * 0.03, t * 0.15));
    ray         = pow(max(ray, 0.0), 0.7);

    float flicker = 0.88 + 0.12 * sin(t * 3.0 + hash(u * 200.0) * 6.28);

    float dynMod    = (0.45 * ray + 0.35 * sway + 0.2) * flicker;
    float intensity = raw * dynMod;

    // Single green; keep curtain motion as brightness variation (not hue).
    vec3 color = vec3(0.10, 1.00, 0.25) * mix(0.75, 1.15, clamp(dynMod, 0.0, 1.0));

    /* ── Alpha with limb handling ──────────────────────────────── */
    float facing = max(vViewNormal.z, 0.0);
    float limb = (0.3 + 0.7 * facing);
    // Opacity encodes OVATION probability: 100% -> fully opaque, 50% -> 50% opacity.
    float p = clamp(raw, 0.0, 1.0);
    float alpha = p * 0.75 * limb;

    gl_FragColor = vec4(color, clamp(alpha, 0.0, 0.75));
  }
`;

export const auroraForecastFragmentShader = `
  uniform sampler2D uAuroraMap;
  uniform vec3      uSunDir;
  uniform float     uKpIndex;

  varying vec2 vUv;
  varying vec3 vViewNormal;
  varying vec3 vLocalNormal;

  void main() {
    float raw = texture2D(uAuroraMap, vUv).r;
    if (raw < 0.01) { gl_FragColor = vec4(0.0); return; }

    // Same oval geometry as curtains mode (Kp + high-intensity tightening)
    float latDeg = 90.0 - vUv.y * 180.0;
    float absLat = abs(latDeg);
    float kpN    = clamp(uKpIndex / 9.0, 0.0, 1.0);
    float latLowBase = mix(64.0, 50.0, kpN);
    float bandW      = 12.0;
    float tighten    = smoothstep(0.5, 1.0, raw) * 6.0;
    float lat0       = latLowBase + tighten;
    float latMask    = smoothstep(lat0, lat0 + bandW, absLat);

    float p = clamp(raw * 1.15, 0.0, 1.0) * latMask;
    if (p < 0.01) { gl_FragColor = vec4(0.0); return; }

    // Dim on day side, but keep visible
    float sunDot = dot(vLocalNormal, uSunDir);
    float night  = smoothstep(0.25, -0.25, sunDot);
    float dayDim = mix(0.35, 1.0, night);

    vec3 col = vec3(0.10, 1.00, 0.25);

    float facing = max(vViewNormal.z, 0.0);
    float limb = (0.25 + 0.75 * facing);
    float alpha = clamp(p, 0.0, 1.0) * 0.80 * limb * dayDim;

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.8));
  }
`;