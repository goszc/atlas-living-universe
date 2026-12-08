import { glslFbm, glslMath } from './chunks';

export const accretionVertexShader = /* glsl */ `
uniform float uInner;
uniform float uOuter;

varying float vRadius;
varying float vAngle;
varying vec3 vWorldPos;

void main() {
  float r = length(position.xy);
  vRadius = (r - uInner) / max(uOuter - uInner, 0.001);
  vAngle = atan(position.y, position.x);
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorldPos = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const accretionFragmentShader = /* glsl */ `
${glslMath}
${glslFbm}

uniform sampler2D uNoise;
uniform float uTime;
uniform float uOpacity;
uniform vec3 uHot;
uniform vec3 uMid;
uniform vec3 uOuterColor;
uniform vec3 uCenter;
uniform float uPhase;

varying float vRadius;
varying float vAngle;
varying vec3 vWorldPos;

void main() {
  if (vRadius < 0.0 || vRadius > 1.0) discard;
  float r = vRadius;

  float twist = log(r * 5.0 + 1.0) * 1.6 + uPhase - uTime * 0.11;
  float c1 = cos(vAngle + twist);
  float s1 = sin(vAngle + twist);
  float c2 = cos(vAngle * 1.0 + twist * 0.55);
  float s2 = sin(vAngle * 1.0 + twist * 0.55);

  // Anisotropic sampling: stretched around the orbit, thin across it.
  vec3 p1 = vec3(c1 * 2.1, s1 * 2.1, r * 1.15) * 2.6;
  vec3 p2 = vec3(c2 * 5.2, s2 * 5.2, r * 2.1 + uTime * 0.02) * 1.55;
  float n1 = fbm2(p1 + vec3(0.0, 0.0, uTime * 0.012));
  float n2 = fbm2(p2 - vec3(0.0, 0.0, uTime * 0.02));

  float streak = n1 * 0.58 + n2 * 0.42;
  float turbulence = smoothstep(-0.22, 0.62, streak);
  float hotSpots = pow(saturate(n1 * 0.55 + n2 * 0.55 + 0.1), 4.0);
  float body = smoothstep(0.0, 0.045, r) * smoothstep(1.0, 0.66, r);
  float alpha = body * (0.18 + turbulence * 0.82) * uOpacity;

  vec3 color = mix(uHot, uMid, smoothstep(0.03, 0.36, r));
  color = mix(color, uOuterColor, smoothstep(0.4, 0.93, r));
  color = mix(color, uOuterColor * vec3(1.15, 0.48, 0.84), smoothstep(0.78, 1.0, r) * 0.42);
  color += uHot * (pow(1.0 - r, 9.0) * 1.3 + hotSpots * 0.68);
  color *= 0.92 + turbulence * 0.2;

  // Relativistic beaming on one side of the disc.
  float beaming = 0.66 + 0.36 * pow(saturate(sin(vAngle + 1.15) * 0.5 + 0.5), 2.0);
  color *= beaming;
  color *= 1.0 - smoothstep(0.86, 1.0, r) * 0.74;

  if (alpha < 0.001) discard;
  gl_FragColor = vec4(color * alpha * 1.85, 1.0);
}
`;

export const haloVertexShader = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const haloFragmentShader = /* glsl */ `
${glslMath}

uniform float uTime;
uniform float uOpacity;
uniform vec3 uWhite;
uniform vec3 uAmber;
uniform vec3 uOuter;

varying vec2 vUv;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float angle = atan(p.y, p.x);

  // Event horizon must stay perfectly black ? the halo plane sits in front of it.
  float outside = smoothstep(0.33, 0.375, r);

  // A razor-thin photon ring, then a restrained lensed arc.
  float photon = exp(-pow((r - 0.385) / 0.010, 2.0));
  float photonSoft = exp(-pow((r - 0.385) / 0.022, 2.0)) * 0.035;
  float arc = exp(-pow((r - 0.49) / 0.038, 2.0)) * (0.04 + 0.24 * pow(abs(cos(angle)), 2.0)) * 0.08;
  float outer = exp(-pow((r - 0.68) / 0.16, 2.0)) * 0.003;

  float shimmer = 0.88 + 0.12 * sin(angle * 17.0 + uTime * 0.32) + 0.04 * sin(angle * 41.0 - uTime * 0.7);
  float alpha = (photon + photonSoft + arc + outer) * outside * shimmer * uOpacity;

  vec3 color = mix(uAmber, uWhite, saturate(photon * 1.8 + photonSoft * 1.6));
  color = mix(color, uOuter, smoothstep(0.44, 0.85, r) * 0.18);
  color += uWhite * photon * 2.3;

  gl_FragColor = vec4(color * alpha * 1.7, 1.0);
}
`;

export const bhParticleVertexShader = /* glsl */ `
uniform float uTime;
uniform float uPixelRatio;

attribute float aAngle;
attribute float aRadius;
attribute float aSpeed;
attribute float aSeed;
attribute float aSize;

varying vec3 vColor;
varying float vAlpha;

void main() {
  float angle = aAngle + uTime * aSpeed;
  float radius = aRadius * (0.97 + 0.03 * sin(aSeed * 42.0 + uTime * 0.7));
  float height = sin(aSeed * 33.0 + uTime * 0.35) * (0.8 + radius * 0.012);

  vec3 local = vec3(cos(angle) * radius, height, sin(angle) * radius);
  vec4 world = modelMatrix * vec4(local, 1.0);
  vec4 mv = viewMatrix * world;
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(aSize * uPixelRatio * clamp(450.0 / max(-mv.z, 1.0), 0.4, 2.2), 0.6, 6.0);

  float heat = 1.0 - smoothstep(32.0, 178.0, radius);
  vColor = mix(vec3(1.0, 0.23, 0.13), vec3(1.0, 0.84, 0.58), heat);
  vAlpha = (0.25 + heat * 0.75) * (0.55 + 0.45 * sin(aSeed * 90.0 + uTime * 2.0));
}
`;

export const bhParticleFragmentShader = /* glsl */ `
${glslMath}
varying vec3 vColor;
varying float vAlpha;

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = length(p);
  if (d > 1.0) discard;
  float core = pow(saturate(1.0 - d), 3.0);
  gl_FragColor = vec4(vColor * core * vAlpha, 1.0);
}
`;
