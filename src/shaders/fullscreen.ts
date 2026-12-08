import { glslFbm, glslMath } from './chunks';

export const horizonFragmentShader = /* glsl */ `
${glslMath}
${glslFbm}

uniform float uTime;
uniform float uProgress;
uniform float uOpacity;
varying vec2 vUv;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float angle = atan(p.y, p.x);
  float t = clamp(uProgress, 0.0, 1.0);

  float n1 = fbm3(vec3(cos(angle) * 2.0, sin(angle) * 2.0, log(r + 0.08) * 3.0 - uTime * 0.28));
  float n2 = fbm3(vec3(cos(angle) * 6.0 + 2.0, sin(angle) * 6.0, log(r + 0.08) * 5.0 + uTime * 0.16));
  float streaks = pow(saturate(0.5 + 0.5 * sin(angle * 22.0 + n1 * 8.0 + uTime * 1.15)), 5.0);
  float fineStreaks = pow(saturate(0.5 + 0.5 * sin(angle * 41.0 - n2 * 7.0 - uTime * 0.7)), 8.0);

  float ring = exp(-pow((r - 0.2 - 0.015 * n1) / 0.055, 2.0));
  float innerRing = exp(-pow((r - 0.13) / 0.03, 2.0)) * 0.5;
  float glow = exp(-r * 2.6);
  float center = exp(-r * 7.0);

  vec3 deep = pow(vec3(0.006, 0.008, 0.024), vec3(2.2));
  vec3 cyan = pow(vec3(0.28, 0.82, 1.0), vec3(2.2));
  vec3 violet = pow(vec3(0.45, 0.1, 0.85), vec3(2.2));
  vec3 gold = pow(vec3(1.0, 0.56, 0.22), vec3(2.2));
  vec3 white = vec3(1.0);

  vec3 color = deep;
  color += cyan * (streaks * (0.5 + glow) + fineStreaks * 0.25) * (0.7 + t * 0.6);
  color += violet * glow * (0.45 + 0.55 * n2);
  color += gold * (ring * 0.8 + innerRing) * (0.6 + 0.4 * streaks);
  color += white * center * (0.8 + 0.4 * sin(uTime * 1.7));
  color = mix(color, pow(vec3(0.55, 0.05, 0.02), vec3(2.2)), smoothstep(0.55, 1.0, r) * 0.32);
  color += cyan * pow(saturate(n1 * 0.5 + 0.5), 6.0) * 0.25;

  // A slow spiral shear makes the fall feel like motion, not a still frame.
  color *= 0.85 + 0.15 * sin(angle * 3.0 + uTime * 0.4);
  gl_FragColor = vec4(color, uOpacity);
}
`;

export const genesisFragmentShader = /* glsl */ `
${glslMath}
${glslFbm}

uniform float uTime;
uniform float uProgress;
uniform float uOpacity;
varying vec2 vUv;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float angle = atan(p.y, p.x);
  float t = clamp(uProgress, 0.0, 1.0);
  float time = uTime;

  // The first light: a blinding white-blue flash collapsing into an expanding core.
  float birth = smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.55, 0.85, t));
  float flash = exp(-r * (10.0 - t * 5.0)) * (0.6 + 0.4 * sin(time * 2.0)) * birth;
  float core = exp(-r * (5.0 - t * 2.5)) * birth;

  // Expanding plasma / early cosmic web.
  float expand = 0.12 + t * 2.2;
  vec3 q = vec3(cos(angle) * r * 2.4 / expand, sin(angle) * r * 2.4 / expand, log(r + 0.08) * 2.2 + time * 0.04);
  float warp = fbm3(q * 1.2 + vec3(0.0, 0.0, t * 2.0));
  float web = pow(saturate(ridged4(vec3(cos(angle) * 3.0, sin(angle) * 3.0, r * 3.4 / expand + t * 2.6) + warp * 0.6)), 2.2);
  float clouds = fbm4(vec3(cos(angle) * 2.0, sin(angle) * 2.0, r * 2.0 / expand - time * 0.03));
  float veil = smoothstep(-0.35, 0.7, clouds) * smoothstep(0.0, 0.3, t) * (1.0 - smoothstep(0.82, 1.0, t));

  // Stars appearing through the cooling universe.
  vec2 starGrid = floor(vUv * vec2(360.0, 210.0));
  float starSeed = hash12(starGrid + floor(t * 5.0));
  float star = step(0.9965, starSeed) * smoothstep(0.45, 0.7, t);
  float starGlow = star * (0.5 + 0.5 * sin(time * 2.0 + starSeed * 30.0));

  vec3 deep = pow(vec3(0.004, 0.006, 0.02), vec3(2.2));
  vec3 cyan = pow(vec3(0.3, 0.82, 1.0), vec3(2.2));
  vec3 violet = pow(vec3(0.5, 0.12, 0.85), vec3(2.2));
  vec3 magenta = pow(vec3(1.0, 0.2, 0.55), vec3(2.2));
  vec3 gold = pow(vec3(1.0, 0.62, 0.24), vec3(2.2));
  vec3 white = vec3(1.0);

  vec3 color = deep;
  color += white * (flash * 1.6 + core * 1.2);
  color += cyan * web * veil * 0.8;
  color += violet * web * (1.0 - veil) * 0.6;
  color += magenta * clouds * veil * 0.2;
  color += gold * pow(veil, 2.0) * 0.18;
  color += white * starGlow * 2.2;
  color += cyan * smoothstep(0.7, 0.95, t) * exp(-r * 2.5) * 0.08;

  // The cosmic web recedes to leave a calm field for the 3D universe.
  float fade = smoothstep(0.86, 1.0, t);
  color *= 1.0 - fade * 0.9;
  gl_FragColor = vec4(color, uOpacity);
}
`;

export const fullscreenVertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
