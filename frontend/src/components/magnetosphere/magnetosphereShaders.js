export const fieldVertexShader = /* glsl */ `
  attribute float aDist;
  varying float vDist;
  void main() {
    vDist = aDist;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const fieldFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uKpNorm;
  varying float vDist;
  void main() {
    vec3 near = vec3(0.15, 0.55, 1.00);
    vec3 mid  = vec3(0.28, 0.22, 0.88);
    vec3 far  = vec3(0.48, 0.08, 0.68);
    float t1 = smoothstep(2.0,  6.0, vDist);
    float t2 = smoothstep(5.0, 10.0, vDist);
    vec3 color = mix(mix(near, mid, t1), far, t2);
    float pulse = 0.80 + 0.20 * sin(uTime * 1.2 + vDist * 0.8);
    float storm = 1.0 + uKpNorm * 0.5;
    float inner = smoothstep(1.05, 2.0, vDist);
    float outer = smoothstep(16.0, 5.0, vDist);
    gl_FragColor = vec4(color * 1.4, clamp(0.40 * inner * outer * pulse * storm, 0.0, 0.65));
  }
`;

export const boundaryVertexShader = /* glsl */ `
  attribute float aTheta;
  varying float vTheta;
  void main() {
    vTheta = aTheta;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const currentBoundaryFragmentShader = /* glsl */ `
  uniform float uTime;
  varying float vTheta;
  void main() {
    vec3 dayColor  = vec3(0.10, 0.85, 1.00);
    vec3 flankColor = vec3(0.20, 0.40, 0.90);
    vec3 tailColor  = vec3(0.15, 0.20, 0.65);
    float t = smoothstep(0.0, 0.55, vTheta);
    vec3 color = mix(dayColor, mix(flankColor, tailColor, smoothstep(0.4, 0.9, vTheta)), t);
    float pulse = 0.70 + 0.30 * sin(uTime * 0.8 + vTheta * 4.0);
    float tailFade = smoothstep(1.0, 0.55, vTheta);
    float alpha = 0.30 * pulse * tailFade;
    gl_FragColor = vec4(color * 1.3, clamp(alpha, 0.0, 0.50));
  }
`;

export const forecastBoundaryFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uUrgency;
  varying float vTheta;
  void main() {
    vec3 dayColor   = vec3(1.00, 0.75, 0.10);
    vec3 flankColor = vec3(1.00, 0.30, 0.08);
    vec3 tailColor  = vec3(0.80, 0.15, 0.05);
    float t = smoothstep(0.0, 0.7, vTheta);
    vec3 color = mix(dayColor, mix(flankColor, tailColor, smoothstep(0.35, 0.85, vTheta)), t);
    float wave = 0.55 + 0.45 * sin(uTime * 2.5 + vTheta * 6.0);
    float dash = smoothstep(0.1, 0.5, sin(uTime * 0.8 + vTheta * 4.5));
    float urgencyBoost = 1.0 + uUrgency * 1.2;
    float tailFade = smoothstep(1.0, 0.50, vTheta);
    float alpha = 0.45 * wave * dash * urgencyBoost * tailFade;
    gl_FragColor = vec4(color * 1.8, clamp(alpha, 0.0, 0.75));
  }
`;