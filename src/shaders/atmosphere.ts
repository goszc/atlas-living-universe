import { glslMath } from './chunks';

export const atmosphereVertexShader = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vWorldPos;

void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorldPos = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

/**
 * Additive limb scattering. Rendered on a slightly larger BackSide shell, so
 * only the silhouette survives depth testing against the planet.
 */
export const atmosphereFragmentShader = /* glsl */ `
${glslMath}

uniform vec3 uStarPos;
uniform vec3 uColor;
uniform vec3 uSunColor;
uniform float uIntensity;
uniform float uPower;
uniform float uTime;

varying vec3 vNormalW;
varying vec3 vWorldPos;

void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uStarPos - vWorldPos);

  float rim = pow(1.0 - abs(dot(N, V)), uPower);
  float light = smoothstep(-0.35, 0.65, dot(N, L));
  float breathe = 0.92 + 0.08 * sin(uTime * 0.2);

  vec3 color = mix(uColor, uSunColor, light * 0.7);
  float alpha = rim * (0.1 + light * 0.9) * uIntensity * breathe;

  gl_FragColor = vec4(color * alpha, 1.0);
}
`;
