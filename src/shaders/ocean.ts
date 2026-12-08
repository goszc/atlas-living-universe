import { glslFbm, glslMath } from './chunks';

export const oceanVertexShader = /* glsl */ `
varying vec3 vObj;
varying vec3 vWorldPos;
varying vec3 vNormalW;

void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vObj = normalize(position);
  vWorldPos = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const oceanFragmentShader = /* glsl */ `
${glslMath}
${glslFbm}

uniform float uTime;
uniform vec3 uStarPos;
uniform vec3 uDeep;
uniform vec3 uMid;
uniform vec3 uShallow;
uniform vec3 uLand;
uniform vec3 uHighland;
uniform vec3 uIce;
uniform vec3 uSunColor;
uniform vec3 uAtmosphereColor;
uniform vec3 uBiolum;
uniform vec3 uSeed;

varying vec3 vObj;
varying vec3 vWorldPos;
varying vec3 vNormalW;

void main() {
  vec3 p = normalize(vObj);
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uStarPos - vWorldPos);

  vec3 seed = uSeed;
  float warp = fbm3(p * 1.45 + seed + vec3(0.0, uTime * 0.0015, 0.0));
  float base = fbm4(p * 2.15 + seed + vec3(warp * 0.65, 0.0, -warp * 0.4));
  float detail = fbm3(p * 5.6 + vec3(warp * 1.4) + seed * 1.7);
  float mountains = ridged4(p * 8.2 + warp * 0.7 + seed);

  float height = base * 0.78 + detail * 0.25 + warp * 0.08;
  float land = smoothstep(0.125, 0.16, height);
  float altitude = smoothstep(0.12, 0.42, height);
  float depth = smoothstep(0.08, -0.4, height);

  vec3 ocean = mix(uShallow, uMid, smoothstep(0.0, 0.55, depth));
  ocean = mix(ocean, uDeep, smoothstep(0.5, 1.0, depth));
  ocean += uMid * pow(saturate(dot(N, L)), 2.0) * 0.04;

  vec3 terrain = mix(uLand, uHighland, smoothstep(0.18, 0.82, altitude + mountains * 0.16));
  terrain = mix(terrain, uHighland * 1.14, smoothstep(0.76, 1.0, altitude) * 0.5);
  terrain *= 0.82 + mountains * 0.22;

  vec3 color = mix(ocean, terrain, land);

  // Ice caps, slightly broken by the underlying relief.
  float ice = smoothstep(0.74, 0.9, abs(p.y) + detail * 0.055);
  color = mix(color, uIce, ice * 0.92);

  float ndl = dot(N, L);
  float day = smoothstep(-0.08, 0.4, ndl);
  float twilight = smoothstep(-0.28, 0.08, ndl) * (1.0 - day);

  vec3 H = normalize(L + V);
  float spec = pow(saturate(dot(N, H)), 140.0) * (1.0 - land) * (1.0 - ice) * 1.5;
  float fresnel = pow(1.0 - saturate(dot(N, V)), 3.0);

  vec3 lit = color * (0.012 + day * 0.92);
  lit += uSunColor * spec * 0.45;
  lit += uAtmosphereColor * fresnel * (0.05 + day * 0.22);
  lit += uAtmosphereColor * twilight * 0.025;

  // Bioluminescent shorelines on the night side.
  float shore = smoothstep(0.065, 0.04, abs(height - 0.06)) * (1.0 - ice);
  float bloomPulse = 0.55 + 0.45 * sin(uTime * 0.55 + base * 9.0);
  lit += uBiolum * shore * (1.0 - day) * 0.12 * bloomPulse;

  gl_FragColor = vec4(lit, 1.0);
}
`;

export const moonVertexShader = /* glsl */ `
varying vec3 vObj;
varying vec3 vWorldPos;
varying vec3 vNormalW;

void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vObj = normalize(position);
  vWorldPos = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const moonFragmentShader = /* glsl */ `
${glslMath}
${glslFbm}

uniform vec3 uStarPos;
uniform vec3 uBase;
uniform vec3 uDark;
uniform float uSeed;

varying vec3 vObj;
varying vec3 vWorldPos;
varying vec3 vNormalW;

void main() {
  vec3 p = normalize(vObj);
  vec3 N = normalize(vNormalW);
  vec3 L = normalize(uStarPos - vWorldPos);
  vec3 V = normalize(cameraPosition - vWorldPos);

  float craters = ridged4(p * 5.0 + uSeed * 13.0);
  float grain = fbm4(p * 17.0 + uSeed * 7.0);
  float maria = smoothstep(0.52, 0.72, fbm3(p * 2.1 + uSeed));
  vec3 color = mix(uDark, uBase, 0.35 + craters * 0.5 + grain * 0.18);
  color = mix(color, uDark, maria * 0.55);

  float day = smoothstep(-0.12, 0.45, dot(N, L));
  float rim = pow(1.0 - saturate(dot(N, V)), 2.5);
  color *= 0.02 + day * 1.15;
  color += color * rim * 0.18;

  gl_FragColor = vec4(color, 1.0);
}
`;
