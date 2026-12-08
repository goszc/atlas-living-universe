import { glslFbm, glslMath } from './chunks';

export const gasGiantVertexShader = /* glsl */ `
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

export const gasGiantFragmentShader = /* glsl */ `
${glslMath}
${glslFbm}

uniform float uTime;
uniform vec3 uStarPos;
uniform vec3 uRust;
uniform vec3 uAmber;
uniform vec3 uCream;
uniform vec3 uPale;
uniform vec3 uStorm;
uniform vec3 uRim;

varying vec3 vObj;
varying vec3 vWorldPos;
varying vec3 vNormalW;

void main() {
  vec3 p = normalize(vObj);
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uStarPos - vWorldPos);

  float lat = p.y;
  float lon = atan(p.z, p.x);

  float turbulence = fbm4(vec3(p.x * 2.1, p.y * 5.6, p.z * 2.1) + vec3(0.0, 0.0, 0.0) + uTime * 0.0035);
  float fineTurb = fbm3(p * 12.0 + vec3(turbulence * 1.2, uTime * 0.005, 0.0));

  float band = sin(lat * 17.0 + turbulence * 2.1 + sin(lon) * 0.08);
  float fineBand = sin(lat * 62.0 + turbulence * 4.0 + fineTurb * 1.4);
  float bandValue = band * 0.5 + 0.5;

  vec3 color = mix(uRust, uAmber, smoothstep(0.12, 0.55, bandValue));
  color = mix(color, uCream, smoothstep(0.56, 0.82, bandValue));
  color = mix(color, uPale, smoothstep(0.83, 1.0, bandValue) * 0.8);
  color = mix(color, uRust, (0.5 - 0.5 * fineBand) * 0.18);

  // Polar haze.
  float polar = smoothstep(0.7, 0.98, abs(lat));
  color = mix(color, uPale, polar * 0.24);

  // Great storm — an ellipse of churned copper.
  float dlon = mod(lon - 1.1 + PI, TAU) - PI;
  vec2 stormCoord = vec2(dlon * 0.62, (lat - 0.3) * 1.8);
  float stormD = length(stormCoord);
  float stormSwirl = 0.5 + 0.5 * sin(stormD * 34.0 - uTime * 0.1 + turbulence * 3.0);
  float storm = smoothstep(0.42, 0.1, stormD);
  float stormCore = smoothstep(0.28, 0.02, stormD);
  color = mix(color, uStorm, storm * (0.5 + stormSwirl * 0.4));
  color = mix(color, uCream, smoothstep(0.36, 0.42, stormD) * smoothstep(0.5, 0.36, stormD) * 0.35);
  color = mix(color, uStorm * 1.35, stormCore * 0.65);
  color = mix(color, uCream, pow(stormCore, 5.0) * 0.35);

  // Atmospheric limb.
  float rim = pow(1.0 - saturate(dot(N, V)), 3.0);
  color += uRim * rim * 0.08;

  float ndl = dot(N, L);
  float day = smoothstep(-0.1, 0.42, ndl);
  float forward = pow(saturate(dot(V, -L)), 3.0);

  vec3 lit = color * (0.03 + day * 0.76);
  lit += uRim * rim * (0.1 + day * 0.36);
  lit += uRim * forward * 0.05;
  lit += color * pow(day, 2.5) * 0.08;

  gl_FragColor = vec4(lit, 1.0);
}
`;

export const ringsVertexShader = /* glsl */ `
attribute float aRingAngle;
attribute float aRingRadius;

varying float vRadius;
varying float vAngle;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  vRadius = aRingRadius;
  vAngle = aRingAngle;

  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorldPos = world.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const ringsFragmentShader = /* glsl */ `
${glslMath}

uniform sampler2D uNoise;
uniform float uTime;
uniform vec3 uPlanetPos;
uniform vec3 uStarPos;
uniform float uPlanetRadius;
uniform vec3 uCream;
uniform vec3 uAmber;
uniform vec3 uSlate;

varying float vRadius;
varying float vAngle;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  if (vRadius < 0.0 || vRadius > 1.0) discard;

  float angleU = (vAngle / TAU) + 0.5;
  float n1 = texture2D(uNoise, vec2(angleU * 2.0, vRadius * 3.2)).r;
  float n2 = texture2D(uNoise, vec2(angleU * 5.5, vRadius * 11.0)).a;
  float n3 = texture2D(uNoise, vec2(angleU * 1.2 + 0.3, vRadius * 1.7 + 0.6)).b;

  float fineBands = sin(vRadius * 165.0 + n1 * 14.0 + n2 * 3.0);
  float fineBands2 = sin(vRadius * 360.0 - n2 * 9.0);
  float band = 0.62 + fineBands * 0.13 + fineBands2 * 0.05;

  // Gaps: Cassini division, Encke gap and a few finer lanes.
  float cassini = smoothstep(0.03, 0.008, abs(vRadius - 0.6));
  float encke = smoothstep(0.016, 0.003, abs(vRadius - 0.88));
  float lane = smoothstep(0.05, 0.005, abs(vRadius - 0.28));
  float gaps = 1.0 - (cassini * 0.93 + encke * 0.8 + lane * 0.35);

  float alpha = mix(0.14, 0.9, n1 * 0.5 + n2 * 0.3 + band * 0.25);
  alpha *= smoothstep(0.0, 0.045, vRadius) * smoothstep(1.0, 0.94, vRadius);
  alpha *= gaps;
  alpha *= 0.66;

  vec3 color = mix(uAmber, uCream, smoothstep(0.18, 0.75, n1 + band * 0.18));
  color = mix(color, uSlate, smoothstep(0.5, 0.95, n3) * 0.38);
  color *= 0.7 + band * 0.35;

  // The planet's shadow across the rings.
  vec3 toStar = normalize(uStarPos - vWorldPos);
  vec3 toPlanet = uPlanetPos - vWorldPos;
  float along = dot(toPlanet, toStar);
  float perp = length(toPlanet - toStar * along);
  float shadow = along > 0.0 ? smoothstep(uPlanetRadius * 0.92, uPlanetRadius * 1.28, perp) : 1.0;
  float shadowSoft = mix(0.1, 1.0, shadow);

  // Forward scattering when the star is behind the rings.
  float forward = pow(saturate(dot(normalize(cameraPosition - vWorldPos), -toStar)), 2.0);
  color += uCream * forward * 0.1;

  color *= shadowSoft;
  color *= 0.86;

  gl_FragColor = vec4(color, alpha);
}
`;

export const cloudVertexShader = /* glsl */ `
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

export const cloudFragmentShader = /* glsl */ `
${glslMath}
${glslFbm}

uniform float uTime;
uniform vec3 uStarPos;
uniform vec3 uCloudColor;
uniform vec3 uShadowColor;
uniform float uDensity;
uniform float uSpeed;

varying vec3 vObj;
varying vec3 vWorldPos;
varying vec3 vNormalW;

void main() {
  vec3 p = normalize(vObj);
  vec3 N = normalize(vNormalW);
  vec3 L = normalize(uStarPos - vWorldPos);

  vec3 flow = p * 2.7 + vec3(uTime * 0.008 * uSpeed, 0.0, uTime * 0.004);
  float warp = fbm3(flow * 0.85 + 3.1);
  float n = fbm4(flow + vec3(warp * 0.8));
  float detail = fbm2(p * 9.0 + vec3(warp * 1.5, uTime * 0.005, 0.0));
  float density = n + detail * 0.22;

  float alpha = smoothstep(uDensity, uDensity + 0.26, density) * 0.72;
  alpha *= smoothstep(-0.9, 0.9, dot(N, L) + 0.35);
  if (alpha < 0.005) discard;

  float light = smoothstep(-0.12, 0.6, dot(N, L));
  vec3 color = mix(uShadowColor, uCloudColor, light);
  color *= 0.85 + detail * 0.12;

  gl_FragColor = vec4(color, alpha);
}
`;
