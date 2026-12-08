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
