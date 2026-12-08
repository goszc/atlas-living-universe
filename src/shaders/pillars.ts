import { glslFbm, glslMath } from './chunks';

export const pillarVertexShader = /* glsl */ `
${glslFbm}

uniform float uTime;
uniform float uSeed;
uniform float uHeight;
uniform float uRadius;

varying vec3 vObj;
varying vec3 vWorldPos;
varying vec3 vNormalW;

void main() {
  vec3 p = position;
  float yN = clamp(p.y / max(uHeight, 1.0), 0.0, 1.0);

  float n = fbm3(vec3(p.x * 0.035, p.y * 0.018 + uTime * 0.003, p.z * 0.035) + uSeed * 7.0);
  float n2 = fbm3(vec3(p.x * 0.11 - uTime * 0.002, p.y * 0.05, p.z * 0.11) - uSeed * 3.0);
  float disp = (n * 0.14 + n2 * 0.055) * uRadius * (0.25 + yN * 1.2);

  vec3 pos = p + normal * disp;
  pos.x += sin(uTime * 0.045 + uSeed * 10.0 + yN * 4.0) * yN * yN * 2.6;

  vec4 world = modelMatrix * vec4(pos, 1.0);
  vObj = pos;
  vWorldPos = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);

  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const pillarFragmentShader = /* glsl */ `
${glslMath}
${glslFbm}

uniform float uTime;
uniform float uSeed;
uniform float uHeight;
uniform vec3 uLightPos;
uniform vec3 uCoolPos;
uniform vec3 uCoolColor;
uniform vec3 uDustDark;
uniform vec3 uDustWarm;
uniform vec3 uRim;
uniform vec3 uGlow;

varying vec3 vObj;
varying vec3 vWorldPos;
varying vec3 vNormalW;

void main() {
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uLightPos - vWorldPos);
  vec3 L2 = normalize(uCoolPos - vWorldPos);
  vec3 N = normalize(vNormalW);

  float diff = max(dot(N, L), 0.0);
  float coolDiff = max(dot(N, L2), 0.0);
  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.7);
  float h = clamp(vObj.y / max(uHeight, 1.0), 0.0, 1.0);

  float bands = fbm4(vec3(vObj.x * 0.032, vObj.y * 0.012, vObj.z * 0.032) + uSeed * 9.0);
  float veins = fbm3(vec3(vObj.x * 0.085, vObj.y * 0.035, vObj.z * 0.085) + uSeed * 3.0);
  float grain = fbm3(vec3(vObj.x * 0.15, vObj.y * 0.05, vObj.z * 0.15) - uSeed * 4.0);
  float erosion = fbm2(vec3(vObj.x * 0.006, vObj.y * 0.004, vObj.z * 0.006) + 2.0);
  N = normalize(vNormalW + vec3(veins, grain, bands) * 0.1);
  diff = max(dot(N, L), 0.0);
  coolDiff = max(dot(N, L2), 0.0);
  rim = pow(1.0 - max(dot(N, V), 0.0), 2.7);

  vec3 color = mix(uDustDark, uDustWarm, smoothstep(-0.55, 0.55, bands) * 0.78 + grain * 0.16 + veins * 0.08);
  color *= 0.11 + diff * 0.5;
  color *= 0.7 + 0.3 * smoothstep(-0.4, 0.45, veins);
  color += uRim * rim * (0.24 + diff * 0.95) * (0.82 + veins * 0.18);
  color += uGlow * pow(rim, 2.4) * 0.14;
  color += uCoolColor * coolDiff * 0.16;
  color += uGlow * pow(smoothstep(0.5, 1.0, bands + h * 0.25), 3.0) * 0.12;
  color *= 0.68 + 0.32 * smoothstep(-0.55, 0.55, grain);
  color *= 0.9 + erosion * 0.16;

  gl_FragColor = vec4(color, 1.0);
}
`;

export const pillarShellFragmentShader = /* glsl */ `
${glslMath}
${glslFbm}

uniform float uTime;
uniform float uSeed;
uniform float uOpacity;
uniform vec3 uRim;
uniform vec3 uGlow;

varying vec3 vObj;
varying vec3 vWorldPos;
varying vec3 vNormalW;

void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float rim = pow(1.0 - abs(dot(N, V)), 2.0);
  float n = fbm3(vec3(vObj.x * 0.018, vObj.y * 0.01 + uTime * 0.002, vObj.z * 0.018) + uSeed * 5.0) * 0.5 + 0.5;
  float alpha = rim * (0.15 + n * 0.42) * uOpacity;
  vec3 color = mix(uRim, uGlow, smoothstep(0.35, 0.9, n));
  gl_FragColor = vec4(color * alpha, 1.0);
}
`;

export const jetVertexShader = /* glsl */ `
uniform float uHeight;
varying float vT;
varying vec3 vWorldPos;
varying vec3 vNormalW;

void main() {
  vT = clamp(position.y / uHeight + 0.5, 0.0, 1.0);
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorldPos = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const jetFragmentShader = /* glsl */ `
${glslMath}
${glslFbm}

uniform float uTime;
uniform float uSeed;
uniform vec3 uCore;
uniform vec3 uEdge;

varying float vT;
varying vec3 vWorldPos;
varying vec3 vNormalW;

void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float facing = pow(1.0 - abs(dot(N, V)), 1.8);
  float n = fbm3(vec3(vWorldPos.x * 0.02, vWorldPos.y * 0.012 + uTime * 0.06, vWorldPos.z * 0.02) + uSeed);
  float streak = smoothstep(0.15, 0.85, n * 0.5 + 0.5);
  float alpha = smoothstep(0.0, 0.16, vT) * pow(1.0 - vT, 1.8) * (0.2 + streak * 0.65) * facing;
  vec3 color = mix(uCore, uEdge, vT);
  color += uCore * pow(1.0 - vT, 4.0) * 0.8;
  gl_FragColor = vec4(color * alpha * 1.8, 1.0);
}
`;

export const pillarPlaneVertexShader = /* glsl */ `
uniform vec2 uSize;
varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vNormalW;

void main() {
  vUv = uv;
  vec3 local = vec3(position.x * uSize.x, position.y * uSize.y, 0.0);
  vec4 world = modelMatrix * vec4(local, 1.0);
  vWorldPos = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const pillarDustFragmentShader = /* glsl */ `
${glslMath}

uniform sampler2D uNoise;
uniform float uTime;
uniform float uSeed;
uniform float uOpacity;
uniform float uLit;
uniform vec3 uDust;
uniform vec3 uWarm;
uniform vec3 uCool;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vNormalW;

void main() {
  float y = clamp(vUv.y, 0.0, 1.0);
  vec2 p = vUv * 2.0 - 1.0;

  // The column is wider at the base and tapers into eroded fingers at the top.
  float taper = mix(1.06, 0.5, smoothstep(0.06, 0.96, y));
  float px = p.x / taper;

  vec2 q = vec2(p.x * 0.7 + uSeed * 3.17, y * 1.15 + uSeed * 1.7);
  float n1 = texture2D(uNoise, q * 0.31 + vec2(0.0, uTime * 0.0012)).r;
  float n2 = texture2D(uNoise, q * 0.86 + vec2(0.37, 0.11) - vec2(0.0, uTime * 0.0018)).g;
  float n3 = texture2D(uNoise, q * 2.35 + vec2(0.73, 0.41)).b;
  float n4 = texture2D(uNoise, q * 5.1 - vec2(0.21, 0.53)).a;

  float wobble = (n1 - 0.5) * 0.5 + (n2 - 0.5) * 0.2;
  float edge = abs(px) + wobble;

  float body = smoothstep(1.02, 0.52, edge);
  body *= smoothstep(0.0, 0.055, y);
  body *= 1.0 - smoothstep(0.93, 1.0, y) * 0.5;
  float erosion = smoothstep(0.24, 0.62, n2 * 0.68 + n3 * 0.32);
  body *= 0.18 + 0.82 * erosion;
  body = clamp(body, 0.0, 1.0);
  if (body < 0.008) discard;

  float striation = n2 * 0.5 + n3 * 0.35 + n4 * 0.15;
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float rim = pow(1.0 - abs(dot(N, V)), 1.5);
  float litSide = smoothstep(-0.45, 0.9, px) * uLit;
  float top = smoothstep(0.46, 1.0, y);

  vec3 color = uDust;
  color += uWarm * rim * (0.22 + 0.62 * litSide);
  color += uWarm * top * smoothstep(0.45, 0.96, abs(px)) * 0.5;
  color += uCool * rim * (1.0 - litSide) * 0.2;
  color += uWarm * pow(striation, 3.0) * 0.09;

  float alpha = body * uOpacity * (0.72 + striation * 0.28);
  gl_FragColor = vec4(color, alpha);
}
`;

export const pillarGlowFragmentShader = /* glsl */ `
${glslMath}

uniform sampler2D uNoise;
uniform float uTime;
uniform float uSeed;
uniform float uOpacity;
uniform vec3 uWarm;
uniform vec3 uCool;

varying vec2 vUv;

void main() {
  float y = clamp(vUv.y, 0.0, 1.0);
  vec2 p = vUv * 2.0 - 1.0;
  float taper = mix(1.05, 0.52, smoothstep(0.05, 0.96, y));
  float px = p.x / taper;

  vec2 q = vec2(p.x * 0.6 + uSeed * 2.7, y * 1.3 + uSeed * 1.1);
  float n1 = texture2D(uNoise, q * 0.4 + vec2(0.0, uTime * 0.001)).r;
  float n2 = texture2D(uNoise, q * 1.3 + 0.41).g;

  float wobble = (n1 - 0.5) * 0.55 + (n2 - 0.5) * 0.2;
  float silhouette = exp(-pow((abs(px) + wobble) / 0.92, 2.0) * 2.1);
  float veil = smoothstep(0.0, 0.12, y) * (1.0 - smoothstep(0.82, 1.02, y));
  float halo = pow(silhouette, 2.2) * veil;
  float rim = smoothstep(0.6, 1.0, abs(px) + wobble) * veil;

  float heat = smoothstep(0.15, 0.95, y);
  vec3 color = mix(uCool, uWarm, heat);
  float alpha = (halo * 0.1 + rim * 0.2) * uOpacity * (0.55 + n2 * 0.45);
  if (alpha < 0.002) discard;
  gl_FragColor = vec4(color * alpha * 1.5, 1.0);
}
`;

export const pillarBaseFragmentShader = /* glsl */ `
${glslMath}

uniform sampler2D uNoise;
uniform float uTime;
uniform float uSeed;
uniform float uOpacity;
uniform vec3 uColorA;
uniform vec3 uColorB;

varying vec2 vUv;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float d = length(p * vec2(1.0, 2.6));
  float n1 = texture2D(uNoise, vUv * 0.7 + vec2(uSeed, uTime * 0.0015)).r;
  float n2 = texture2D(uNoise, vUv * 1.8 - vec2(uSeed * 2.0, uTime * 0.001)).g;
  float cloud = smoothstep(0.3, 0.75, n1 * 0.65 + n2 * 0.35);
  float mask = smoothstep(1.0, 0.05, d);
  float alpha = mask * cloud * uOpacity;
  if (alpha < 0.002) discard;
  vec3 color = mix(uColorA, uColorB, cloud);
  gl_FragColor = vec4(color * alpha * 1.25, 1.0);
}
`;
