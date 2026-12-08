import { glslHash } from './chunks';

export const fullscreenVertexShader = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/**
 * Screen-space approximation of a gravitational lens. The black hole's
 * projected position and angular radius are supplied every frame, and the
 * already-composed HDR scene is radially displaced around it.
 */
export const lensFragmentShader = /* glsl */ `
${glslHash}

uniform sampler2D tDiffuse;
uniform vec2 uCenter;
uniform float uRadius;
uniform float uAspect;
uniform float uStrength;
uniform float uSpin;
uniform float uTime;
uniform float uActive;

varying vec2 vUv;

vec2 clampUv(vec2 uv) {
  return clamp(uv, vec2(0.0), vec2(1.0));
}

void main() {
  vec2 uv = vUv;
  if (uActive < 0.001) {
    gl_FragColor = texture2D(tDiffuse, uv);
    return;
  }

  vec2 center = uCenter;
  vec2 d = uv - center;
  d.x *= uAspect;
  float r = length(d);
  float R = max(uRadius, 0.0008);

  float horizon = smoothstep(R * 0.92, R * 1.02, r);
  float bend = uStrength * (R * R) / max(r * r, R * R * 0.16) * 0.72;
  bend = clamp(bend, 0.0, 1.15);
  vec2 dir = d / max(r, 1e-5);
  vec2 tangent = vec2(-dir.y, dir.x);

  vec2 bendVec = dir * bend + tangent * bend * 0.28 * uSpin;
  bendVec.x /= uAspect;

  vec2 chroma = dir * bend * 0.011;
  chroma.x /= uAspect;

  vec3 color;
  color.r = texture2D(tDiffuse, clampUv(uv + bendVec + chroma)).r;
  color.g = texture2D(tDiffuse, clampUv(uv + bendVec)).g;
  color.b = texture2D(tDiffuse, clampUv(uv + bendVec - chroma)).b;

  // Pinch to pure black inside the event horizon.
  color *= horizon;

  // A faint photon-ring bloom and the warm forward-scattered rim.
  float rim = exp(-pow((r - R * 1.1) / (R * 0.11 + 0.0008), 2.0));
  float rimWide = exp(-pow((r - R * 1.26) / (R * 0.28 + 0.001), 2.0)) * 0.014;
  float halo = exp(-r * (1.0 / max(R * 2.2, 0.001))) * 0.004;

  vec3 warm = vec3(1.0, 0.62, 0.28);
  vec3 pale = vec3(1.0, 0.92, 0.78);
  color += warm * (rim * 0.06 + rimWide + halo) * uStrength;
  color += pale * rim * 0.02 * uStrength;

  // Very slight particle shimmer around the hole.
  float noise = hash12(uv * 900.0 + uTime * 0.7) - 0.5;
  color += color * noise * 0.012 * uStrength;

  gl_FragColor = vec4(color, 1.0);
}
`;

export const finishFragmentShader = /* glsl */ `
${glslHash}

uniform sampler2D tDiffuse;
uniform float uTime;
uniform vec2 uResolution;
uniform float uVignette;
uniform float uGrain;

varying vec2 vUv;

void main() {
  vec2 uv = vUv;
  vec2 centered = uv - 0.5;
  float r2 = dot(centered, centered);

  // Gentle chromatic dispersion toward the edge of the frame.
  vec2 aberration = centered * r2 * 0.0075;
  vec3 color;
  color.r = texture2D(tDiffuse, uv + aberration).r;
  color.g = texture2D(tDiffuse, uv).g;
  color.b = texture2D(tDiffuse, uv - aberration).b;

  float vignette = smoothstep(0.82, 0.18, r2 * 1.75);
  color *= mix(1.0, vignette, uVignette);

  // Very fine animated grain, barely there.
  float g = hash12(uv * uResolution + uTime * 71.0) - 0.5;
  color += g * uGrain;

  // A touch of contrast and shadow density.
  color = clamp(color, 0.0, 1.0);
  color = color * color * (3.0 - 2.0 * color) * 0.14 + color * 0.86;

  gl_FragColor = vec4(color, 1.0);
}
`;
