import { glslHash, glslMath } from './chunks';

export const nebulaVertexShader = /* glsl */ `
uniform vec2 uSize;

varying vec2 vUv;

void main() {
  vUv = uv;
  vec4 center = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec3 billboard = vec3(position.xy * uSize, 0.0);
  gl_Position = projectionMatrix * (center + vec4(billboard, 0.0));
}
`;

export const nebulaFragmentShader = /* glsl */ `
${glslMath}
${glslHash}

uniform sampler2D uNoise;
uniform float uTime;
uniform float uSeed;
uniform float uOpacity;
uniform float uGain;
uniform float uThreshold;
uniform float uRotation;
uniform vec2 uScale;
uniform vec2 uDrift;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorC;

varying vec2 vUv;

void main() {
  vec2 uv = rotate2(vUv - 0.5, uRotation) + 0.5;
  vec2 p = uv * uScale + vec2(uSeed * 17.31, uSeed * 9.77);
  float t = uTime;
  vec2 drift = uDrift * t * 0.006;

  float w1 = texture2D(uNoise, p * 0.31 + drift).r;
  float w2 = texture2D(uNoise, p * 0.31 + vec2(0.413, 0.219) - drift * 0.73).g;
  vec2 warp = (vec2(w1, w2) - 0.5) * 1.55;

  float n1 = texture2D(uNoise, p * 0.56 + warp + drift * 0.45).r;
  float n2 = texture2D(uNoise, p * 1.12 + warp * 0.82 - drift * 0.3 + 0.17).b;
  float n3 = texture2D(uNoise, p * 2.15 + warp * 0.55 + vec2(0.11, 0.37)).a;
  float ridge = texture2D(uNoise, p * 1.7 + warp + 0.53).g;

  float density = n1 * 0.62 + n2 * 0.3 + n3 * 0.16;
  float d = length(vUv - 0.5) * 2.0;
  float mask = smoothstep(1.04, 0.16, d);
  float body = smoothstep(uThreshold, uThreshold + 0.36, density + mask * 0.2);
  body *= mask;

  float filaments = smoothstep(0.54, 0.94, ridge) * body;
  vec3 color = mix(uColorA, uColorB, smoothstep(0.14, 0.88, density + n3 * 0.2));
  color = mix(color, uColorC, filaments * 0.92);
  color += uColorC * pow(body, 2.8) * 0.65;
  color *= 0.72 + body * 0.78;

  float alpha = body * uOpacity;
  if (alpha < 0.002) discard;
  gl_FragColor = vec4(color * alpha * uGain * 0.5, 1.0);
}
`;

export const nebulaDustFragmentShader = /* glsl */ `
${glslMath}
${glslHash}

uniform sampler2D uNoise;
uniform float uTime;
uniform float uSeed;
uniform float uOpacity;
uniform float uRotation;
uniform vec2 uScale;
uniform vec2 uDrift;
uniform vec3 uColorA;
uniform vec3 uColorB;

varying vec2 vUv;

void main() {
  vec2 uv = rotate2(vUv - 0.5, uRotation) + 0.5;
  vec2 p = uv * uScale + vec2(uSeed * 11.3, uSeed * 7.9);
  float t = uTime;
  vec2 drift = uDrift * t * 0.0045;

  float n1 = texture2D(uNoise, p * 0.42 + drift).r;
  float n2 = texture2D(uNoise, p * 0.98 + vec2(0.27, 0.61) - drift * 0.6).b;
  float ridge = texture2D(uNoise, p * 1.6 + 0.33).g;

  float density = n1 * 0.65 + n2 * 0.35;
  float mask = smoothstep(1.0, 0.18, length(vUv - 0.5) * 2.0);
  float body = smoothstep(0.34, 0.74, density + mask * 0.1) * mask;
  float filaments = smoothstep(0.58, 0.95, ridge);

  float alpha = body * uOpacity * 1.15 * (1.0 - filaments * 0.3);
  if (alpha < 0.001) discard;

  vec3 color = uColorA + uColorB * filaments * 0.18 + uColorB * pow(body, 3.0) * 0.25;
  gl_FragColor = vec4(color, alpha);
}
`;

export const bokehVertexShader = /* glsl */ `
${glslHash}

uniform float uTime;
uniform vec2 uMouse;
uniform float uPixelRatio;

varying vec2 vUv;
varying vec3 vColor;
varying float vSeed;
varying float vTwinkle;

void main() {
  vUv = uv;

  vec4 center = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float scale = length(instanceMatrix[0].xyz);
  vec3 seedPos = instanceMatrix[3].xyz;
  float seed = fract(seedPos.x * 0.173 + seedPos.y * 0.311 + seedPos.z * 0.071);

  float drift = sin(uTime * (0.08 + seed * 0.09) + seed * 25.0);
  vec2 mouseOffset = uMouse * (0.8 + seed * 3.2) * 0.7;

  vec3 billboard = vec3(position.xy * scale, 0.0);
  vec2 rot = vec2(
    billboard.x * cos(uTime * 0.03 + seed * 8.0) - billboard.y * sin(uTime * 0.03 + seed * 8.0),
    billboard.x * sin(uTime * 0.03 + seed * 8.0) + billboard.y * cos(uTime * 0.03 + seed * 8.0)
  );

  vec4 mv = center + vec4(rot, drift * 1.2, 0.0);
  mv.xy += mouseOffset;
  gl_Position = projectionMatrix * mv;

  vColor = instanceColor;
  vSeed = seed;
  vTwinkle = 0.72 + 0.28 * sin(uTime * (0.35 + seed) + seed * 43.0);
}
`;

export const bokehFragmentShader = /* glsl */ `
${glslMath}
uniform sampler2D uNoise;
uniform float uOpacity;

varying vec2 vUv;
varying vec3 vColor;
varying float vSeed;
varying float vTwinkle;

void main() {
  vec2 p = vUv - 0.5;
  float d = length(p) * 2.0;
  if (d > 1.0) discard;

  float soft = pow(saturate(1.0 - d), 2.2);
  float grain = texture2D(uNoise, vUv * 0.8 + vSeed * 5.3).r;
  float alpha = soft * (0.35 + grain * 0.5) * uOpacity;

  vec3 color = vColor * (0.45 + grain * 0.4) * vTwinkle;
  gl_FragColor = vec4(color * alpha, 1.0);
}
`;
