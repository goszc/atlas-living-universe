import { glslFbm, glslMath } from './chunks';

export const starVertexShader = /* glsl */ `
${glslFbm}

uniform float uTime;

varying vec3 vObj;
varying vec3 vWorldPos;
varying vec3 vNormalW;
varying vec3 vViewDir;

void main() {
  vec3 n = normalize(position);
  vec3 p = n * 2.35;
  float warp = fbm3(p + vec3(0.0, uTime * 0.012, 0.0));
  float ridges = ridged4(n * 5.2 + vec3(warp * 0.8, uTime * 0.02, 0.0));
  float detail = fbm2(n * 12.0 + vec3(uTime * 0.02, -uTime * 0.01, 0.0));
  float displacement = (warp * 0.55 + (ridges - 0.42) * 0.32 + detail * 0.1) * 0.06;

  vec3 displaced = position * (1.0 + displacement);
  vec4 world = modelMatrix * vec4(displaced, 1.0);

  vObj = displaced;
  vWorldPos = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - world.xyz);

  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const starFragmentShader = /* glsl */ `
${glslMath}
${glslFbm}

uniform float uTime;
uniform float uIntensity;
uniform vec3 uDeep;
uniform vec3 uEmber;
uniform vec3 uGold;
uniform vec3 uWhite;
uniform vec3 uMagenta;
uniform vec3 uAtmosphere;

varying vec3 vObj;
varying vec3 vWorldPos;
varying vec3 vNormalW;
varying vec3 vViewDir;

void main() {
  vec3 p = normalize(vObj);
  float t = uTime;
  float mu = saturate(dot(normalize(vNormalW), normalize(vViewDir)));
  float rim = pow(1.0 - mu, 4.0);

  vec3 q = p * 2.1;
  float warp = fbm3(q + vec3(0.0, t * 0.014, 0.0));
  vec3 warped = q + vec3(warp * 1.2, warp * 0.75, warp * 1.0);

  float plasma = fbm4(warped * 1.25 + vec3(t * 0.02, -t * 0.011, t * 0.015));
  float veins = ridged4(p * 4.2 + vec3(warp * 0.75) - vec3(t * 0.019));
  float fine = fbm2(p * 11.0 + warp * 1.6 + vec3(t * 0.03));

  float heat = saturate(plasma * 0.6 + fine * 0.1 + warp * 0.16 + 0.5);
  float veinsMask = pow(saturate(veins - 0.3), 2.4);

  vec3 color = uDeep;
  color = mix(color, uEmber, smoothstep(0.2, 0.58, heat));
  color = mix(color, uGold, smoothstep(0.44, 0.78, heat));
  color = mix(color, uWhite, smoothstep(0.76, 0.99, heat));
  color += uMagenta * veinsMask * 0.14;
  color += uGold * pow(heat, 3.2) * 0.3;

  // Large, soft sunspot pockets.
  float spot = smoothstep(0.72, 0.94, fbm3(p * 2.2 + vec3(7.0, 2.0, 1.0) + t * 0.006) * 0.5 + 0.5);
  color *= mix(1.0, 0.5, spot * 0.62);

  // The sphere reads as a volume: darker, redder limb, then a fine hot edge.
  color *= mix(0.6, 1.0, pow(mu, 0.32));
  color += uGold * rim * 0.5 + uWhite * rim * 0.1;
  color += uAtmosphere * pow(rim, 1.8) * 0.05;

  float breath = 0.94 + 0.06 * sin(t * 0.18) + 0.03 * sin(t * 0.53);
  color *= uIntensity * breath;

  gl_FragColor = vec4(color, 1.0);
}
`;

export const coronaFragmentShader = /* glsl */ `
${glslMath}
${glslFbm}

uniform float uTime;
uniform float uOpacity;
uniform vec3 uInner;
uniform vec3 uOuter;
uniform vec3 uHalo;

varying vec2 vUv;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;

  float angle = atan(p.y, p.x);
  vec2 polar = vec2(cos(angle) * 1.6, sin(angle) * 1.6);
  float n = fbm3(vec3(polar * 1.7, r * 3.4 - uTime * 0.025) + 12.0);
  float n2 = fbm2(vec3(polar * 4.0 + 3.0, r * 6.0 + uTime * 0.014));

  float rays = pow(saturate(0.5 + 0.5 * sin(angle * 19.0 + n * 5.2 + uTime * 0.04)), 5.0);
  float rays2 = pow(saturate(0.5 + 0.5 * sin(angle * 31.0 - n2 * 4.0 - uTime * 0.05)), 8.0);

  float core = exp(-r * 4.4);
  float halo = exp(-r * 2.05);
  float wisps = (0.5 + 0.5 * n) * exp(-r * 3.1);
  float outer = smoothstep(1.0, 0.22, r);

  float energy = core * 0.86 + halo * 0.22 + wisps * 0.18 + rays * exp(-r * 3.2) * 0.09 + rays2 * exp(-r * 3.8) * 0.025;
  energy *= outer;

  vec3 color = mix(uInner, uOuter, smoothstep(0.02, 0.6, r));
  color = mix(color, uHalo, smoothstep(0.45, 1.0, r) * 0.32);
  color += uInner * pow(rays, 2.0) * 0.35;

  gl_FragColor = vec4(color * energy * uOpacity, 1.0);
}
`;

export const ejectionVertexShader = /* glsl */ `
uniform float uTime;
uniform float uRadius;
uniform float uPixelRatio;

attribute vec3 aDirection;
attribute float aSeed;
attribute float aSpeed;
attribute float aSize;

varying float vAlpha;
varying float vHeat;

void main() {
  float life = fract(aSeed + uTime * 0.028 * (0.55 + aSpeed));
  float rise = pow(life, 0.78);

  vec3 dir = normalize(aDirection);
  vec3 lateral = normalize(cross(dir, vec3(0.0, 1.0, 0.0)) + 0.001);
  float distance = uRadius * (1.015 + rise * (0.5 + aSpeed * 1.55));
  vec3 pos = dir * distance;
  pos += lateral * sin(life * 6.283 + aSeed * 22.0) * distance * 0.055;
  pos.y += rise * rise * uRadius * 0.9;

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;

  float size = aSize * (0.45 + (1.0 - life) * 0.8);
  gl_PointSize = clamp(size * uPixelRatio * (280.0 / max(-mv.z, 1.0)), 0.6, 9.0);

  vAlpha = smoothstep(0.0, 0.06, life) * (1.0 - smoothstep(0.38, 0.98, life));
  vHeat = 1.0 - life;
}
`;

export const ejectionFragmentShader = /* glsl */ `
uniform vec3 uHot;
uniform vec3 uCool;
uniform float uOpacity;

varying float vAlpha;
varying float vHeat;

void main() {
  vec2 coord = gl_PointCoord - 0.5;
  float d = length(coord) * 2.0;
  if (d > 1.0) discard;
  float glow = pow(1.0 - d, 2.6);
  vec3 color = mix(uCool, uHot, vHeat);
  gl_FragColor = vec4(color * glow * vAlpha * uOpacity, 1.0);
}
`;
