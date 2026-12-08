import { glslFbm, glslMath } from './chunks';

export const darkWorldVertexShader = /* glsl */ `
${glslFbm}

uniform float uTime;

varying vec3 vObj;
varying vec3 vWorldPos;
varying vec3 vNormalW;
varying float vDisplacement;

void main() {
  vec3 p = normalize(position);
  float warp = fbm3(p * 2.0 + vec3(0.0, uTime * 0.002, 0.0));
  float ridged = ridged4(p * 4.6 + vec3(warp * 0.8));
  float detail = fbm2(p * 11.0 + vec3(0.0, uTime * 0.001, 0.0));
  float displacement = (warp * 0.5 + (ridged - 0.35) * 0.38 + detail * 0.12) * 0.05;

  vec3 displaced = position * (1.0 + displacement);
  vec4 world = modelMatrix * vec4(displaced, 1.0);

  vObj = normalize(displaced);
  vWorldPos = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vDisplacement = displacement;

  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const darkWorldFragmentShader = /* glsl */ `
${glslMath}
${glslFbm}

uniform float uTime;
uniform vec3 uStarPos;
uniform vec3 uRock;
uniform vec3 uDust;
uniform vec3 uCrack;
uniform vec3 uCrackAlt;
uniform vec3 uRim;

varying vec3 vObj;
varying vec3 vWorldPos;
varying vec3 vNormalW;
varying float vDisplacement;

void main() {
  vec3 p = normalize(vObj);
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uStarPos - vWorldPos);

  float t = uTime;

  vec3 warp = vec3(
    fbm3(p * 1.6 + 3.2),
    fbm3(p * 1.6 + 8.1),
    fbm3(p * 1.6 + 12.7)
  );

  // Sparse ancient fractures, not an all-over web.
  float region = smoothstep(0.32, 0.86, fbm3(p * 1.05 + 17.0) * 0.5 + 0.5);
  float c1 = 1.0 - abs(fbm4(p * 2.25 + warp * 0.52 + 2.0));
  float c2 = 1.0 - abs(fbm3(p * 4.6 - warp * 0.28 + 9.0));
  float broad = pow(saturate(1.0 - abs(fbm3(p * 1.35 + 6.0))), 16.0) * 0.05;

  float cracks = pow(saturate(c1), 28.0) * mix(0.06, 1.0, region);
  float fineCracks = pow(saturate(c2), 52.0) * 0.12 * region;
  float localized = smoothstep(0.15, 0.95, fbm3(p * 1.15 + 21.0) * 0.5 + 0.5);
  float pulse = 0.68 + 0.32 * sin(t * 0.42 + p.y * 5.0 + p.x * 2.0);

  float emissive = (cracks + fineCracks + broad) * (0.32 + localized * 0.6) * pulse;
  vec3 crackColor = mix(uCrack, uCrackAlt, smoothstep(0.55, 0.86, localized));
  crackColor += vec3(1.0, 0.86, 0.9) * pow(saturate(c1), 38.0) * 0.16;

  // Black volcanic glass.
  float mineral = fbm4(p * 4.8 + 2.0);
  float dust = smoothstep(0.0, 0.7, fbm2(p * 2.4 + 9.0) * 0.5 + 0.5);
  vec3 base = mix(uRock, uDust, dust * 0.42 + mineral * 0.14);
  base *= 0.88 + vDisplacement * 7.0;

  float ndl = dot(N, L);
  float day = smoothstep(-0.18, 0.58, ndl);
  float twilight = smoothstep(-0.35, 0.06, ndl) * (1.0 - day);

  vec3 H = normalize(L + V);
  float glass = pow(saturate(dot(N, H)), 110.0) * 0.18 * day;
  float rim = pow(1.0 - saturate(dot(N, V)), 3.0);

  vec3 color = base * (0.006 + day * 0.28);
  color += uRim * glass;
  color += uRim * rim * (0.015 + day * 0.12);
  color += uRim * twilight * 0.015;
  color += crackColor * emissive * 1.08;

  gl_FragColor = vec4(color, 1.0);
}
`;