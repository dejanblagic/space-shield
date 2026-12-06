export const atmVertexShader = `
  varying vec3 vNormal;
  varying vec3 vPosition;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    vPosition = (modelViewMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const atmFragmentShader = `
  uniform vec3 uGlowColor;
  uniform float uIntensity;
  varying vec3 vNormal;
  varying vec3 vPosition;
  void main() {
    vec3 viewDir = normalize(-vPosition);
    float rim = 1.0 - max(dot(viewDir, vNormal), 0.0);
    rim = pow(rim, 2.8);
    gl_FragColor = vec4(uGlowColor, rim * uIntensity);
  }
`;

export const earthVertexShader = `
  varying vec2 vUv;
  varying vec3 vLocalNormal;
  void main() {
    vUv = uv;
    vLocalNormal = normalize(normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const earthFragmentShader = `
  uniform sampler2D uDayMap;
  uniform sampler2D uNightMap;
  uniform vec3 uSunDir;
  uniform float uCloudSoftness;
  varying vec2 vUv;
  varying vec3 vLocalNormal;

  void main() {
    vec3 dayCol = texture2D(uDayMap, vUv).rgb;
    vec3 nightCol = texture2D(uNightMap, vUv).rgb;

    float ndl = dot(vLocalNormal, uSunDir);
    float terminator = smoothstep(-uCloudSoftness, uCloudSoftness, ndl);

    // Night brightness tuned so it's obvious without overpowering day
    vec3 nightBoost = nightCol * 1.35;
    vec3 col = mix(nightBoost, dayCol, terminator);

    // Slight atmospheric darkening on deep night side for contrast
    float nightDeep = smoothstep(0.2, -0.8, ndl);
    col *= mix(1.0, 0.92, nightDeep);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export const earthBWFragmentShader = `
  uniform sampler2D uDayMap;
  uniform vec3 uSunDir;
  uniform float uCloudSoftness;
  varying vec2 vUv;
  varying vec3 vLocalNormal;

  float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
  vec3 blurDay(vec2 uv) {
    // Small blur kernel to remove relief/texture noise (keeps big land/ocean shapes)
    vec2 o = vec2(1.0 / 1024.0, 1.0 / 512.0);
    vec3 c = vec3(0.0);
    c += texture2D(uDayMap, uv).rgb * 0.36;
    c += texture2D(uDayMap, uv + vec2( o.x, 0.0)).rgb * 0.08;
    c += texture2D(uDayMap, uv + vec2(-o.x, 0.0)).rgb * 0.08;
    c += texture2D(uDayMap, uv + vec2(0.0,  o.y)).rgb * 0.08;
    c += texture2D(uDayMap, uv + vec2(0.0, -o.y)).rgb * 0.08;
    c += texture2D(uDayMap, uv + vec2( o.x,  o.y)).rgb * 0.08;
    c += texture2D(uDayMap, uv + vec2(-o.x,  o.y)).rgb * 0.08;
    c += texture2D(uDayMap, uv + vec2( o.x, -o.y)).rgb * 0.08;
    c += texture2D(uDayMap, uv + vec2(-o.x, -o.y)).rgb * 0.08;
    return c;
  }

  void main() {
    vec3 dayCol = blurDay(vUv);

    float ndl = dot(vLocalNormal, uSunDir);
    float terminator = smoothstep(-uCloudSoftness, uCloudSoftness, ndl);

    // Classify land vs ocean from blurred day texture:
    // oceans are typically blue-dominant; land is less blue-dominant.
    float blueDom = dayCol.b - max(dayCol.r, dayCol.g);
    float ocean = smoothstep(0.02, 0.18, blueDom);

    // Flat palette (NOAA-like), no relief.
    vec3 oceanCol = vec3(0.06, 0.07, 0.08);
    vec3 landCol  = vec3(0.25, 0.26, 0.27);
    vec3 col = mix(landCol, oceanCol, ocean);

    // Keep a subtle day/night cue, but much flatter than Curtains mode.
    float night = 1.0 - terminator;
    col *= mix(1.0, 0.78, night);

    gl_FragColor = vec4(col, 1.0);
  }
`;

// Limb glow: natural Rayleigh-style blue (not tied to space-weather alert level)
export const ATMOSPHERE_LIMB_COLOR = '#6eb8f0';
export const ATMOSPHERE_LIMB_INTENSITY = 0.52;