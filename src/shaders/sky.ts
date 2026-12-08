import { glslHash, glslMath } from './chunks';

export const starfieldVertexShader = /* glsl */ `
uniform float uTime;
uniform float uPixelRatio;
uniform float uIntensity;

attribute float aSize;
attribute float aSeed;
attribute float aGlint;
attribute vec3 aColor;

varying vec3 vColor;
varying float vGlint;
varying float vTwinkle;
varying float vSoftness;

void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;

  float distanceToCamera = max(-mv.z, 1.0);
  float scale = clamp(4200.0 / distanceToCamera, 0.8, 2.35);
  float twinkle = 0.7 + 0.3 * sin(uTime * (0.26 + aSeed * 0.9) + aSeed * 39.0);
  gl_PointSize = clamp(aSize * uPixelRatio * scale * twinkle, 1.5, 13.0);

  vColor = aColor;
  vGlint = aGlint;
  vTwinkle = twinkle;
  vSoftness = smoothstep(12000.0, 2600.0, distanceToCamera);
}
`;

export const starfieldFragmentShader = /* glsl */ `
${glslMath}
uniform float uIntensity;

varying vec3 vColor;
varying float vGlint;
varying float vTwinkle;
varying float vSoftness;

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = length(p);
  if (d > 1.0) discard;

  float core = pow(saturate(1.0 - d), 3.4);
  float halo = exp(-d * d * 3.2) * 0.28;

  float hx = max(0.0, 1.0 - abs(p.x) * 11.0) * max(0.0, 1.0 - abs(p.y) * 1.15);
  float hy = max(0.0, 1.0 - abs(p.y) * 11.0) * max(0.0, 1.0 - abs(p.x) * 1.15);
  float glint = (hx + hy) * 0.11 * vGlint;

  float energy = (core + halo + glint) * vTwinkle * mix(0.55, 1.0, vSoftness);
  vec3 color = vColor * energy * uIntensity;

  gl_FragColor = vec4(color, 1.0);
}
`;

export const backdropFragmentShader = /* glsl */ `
${glslMath}
${glslHash}

uniform float uTime;

varying vec3 vDirection;

float fbm2(vec3 p) {
  float a = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 3; i++) {
    a += amp * sin(p.x * 1.7 + p.y * 2.3 + p.z * 1.1);
    p *= 2.03;
    amp *= 0.5;
  }
  return a;
}

void main() {
  vec3 d = normalize(vDirection);
  float n = fbm2(d * 3.0 + vec3(0.0, uTime * 0.0005, 0.0)) * 0.5 + 0.5;

  float bandAxis = dot(d, normalize(vec3(0.42, 0.5, 0.76)));
  float band = exp(-pow(bandAxis * 2.8, 2.0));
  float mottling = smoothstep(0.2, 0.8, n);

  vec3 col = toLinear(vec3(0.010, 0.014, 0.032)) * 0.35;
  col += toLinear(vec3(0.028, 0.022, 0.058)) * mottling * 0.38;
  col += toLinear(vec3(0.075, 0.038, 0.1)) * band * 0.055 * (0.5 + mottling);
  col += toLinear(vec3(0.02, 0.06, 0.1)) * band * 0.04 * (0.5 + n);

  gl_FragColor = vec4(col, 1.0);
}
`;

export const meteorVertexShader = /* glsl */ `
uniform float uPixelRatio;

attribute float aAlpha;
attribute float aSize;
attribute vec3 aColor;

varying vec3 vColor;
varying float vAlpha;

void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(aSize * uPixelRatio * clamp(1400.0 / max(-mv.z, 1.0), 0.5, 2.4), 0.6, 8.0);
  vColor = aColor;
  vAlpha = aAlpha;
}
`;

export const meteorFragmentShader = /* glsl */ `
${glslMath}
varying vec3 vColor;
varying float vAlpha;

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = length(p);
  if (d > 1.0) discard;

  float core = pow(saturate(1.0 - d), 3.4);
  float streak = max(0.0, 1.0 - abs(p.y) * 7.0) * max(0.0, 1.0 - abs(p.x) * 1.0) * 0.35;
  float energy = core + streak;
  gl_FragColor = vec4(vColor * energy * vAlpha * 2.1, 1.0);
}
`;
