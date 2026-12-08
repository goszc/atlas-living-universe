import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Points,
  Scene,
  ShaderMaterial,
  Sphere,
  Vector3,
} from 'three';
import { starfieldFragmentShader, starfieldVertexShader } from '../shaders/sky';
import { mulberry32, randomRange } from '../utils/math';

/**
 * A single interleaved points cloud: deep field, galactic band, and a sparse
 * foreground layer for parallax. One draw call, all GPU driven.
 */
export class Starfield {
  readonly points: Points;
  private readonly material: ShaderMaterial;
  private readonly rng = mulberry32(0xa71a5);

  constructor(scene: Scene, starCount: number) {
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const sizes = new Float32Array(starCount);
    const seeds = new Float32Array(starCount);
    const glints = new Float32Array(starCount);

    const palette = [
      new Color('#bcd8ff'),
      new Color('#e6f1ff'),
      new Color('#ffffff'),
      new Color('#ffe0b8'),
      new Color('#ffc6d8'),
      new Color('#9ec3ff'),
    ];
    const weights = [0.29, 0.22, 0.17, 0.13, 0.07, 0.12];
    const cumulative: number[] = [];
    let sum = 0;
    for (const w of weights) {
      sum += w;
      cumulative.push(sum);
    }

    const sampleColor = (): Color => {
      const r = this.rng() * sum;
      const idx = cumulative.findIndex((v) => r <= v);
      return palette[Math.max(0, idx)];
    };

    const bandNormal = new Vector3(0.32, 0.52, -0.79).normalize();
    const u = new Vector3();
    const v = new Vector3();
    const dir = new Vector3();

    for (let i = 0; i < starCount; i++) {
      const kind = this.rng();
      let radius: number;
      let size: number;
      let glint = 0;

      if (kind < 0.13) {
        radius = randomRange(this.rng, 1200, 2600);
        size = randomRange(this.rng, 1.6, 4.2);
        if (this.rng() > 0.93) {
          size = randomRange(this.rng, 3.6, 5.8);
          glint = 1;
        }
      } else if (kind < 0.33) {
        radius = randomRange(this.rng, 3400, 8000);
        const theta = this.rng() * Math.PI * 2;
        const spread = (this.rng() + this.rng() + this.rng() - 1.5) * 0.16;
        u.set(Math.cos(theta), 0, Math.sin(theta)).normalize();
        v.crossVectors(bandNormal, u).normalize();
        dir.copy(u).addScaledVector(bandNormal, spread).normalize();
        size = randomRange(this.rng, 1.0, 2.8);
      } else {
        radius = randomRange(this.rng, 3000, 8500);
        size = randomRange(this.rng, 1.0, 3.3);
        if (this.rng() > 0.965) {
          size = randomRange(this.rng, 3.8, 6.2);
          glint = 1;
        }
      }

      if (kind >= 0.33 || kind < 0.13) {
        const theta = this.rng() * Math.PI * 2;
        const cosPhi = this.rng() * 2 - 1;
        const sinPhi = Math.sqrt(1 - cosPhi * cosPhi);
        dir.set(Math.cos(theta) * sinPhi, cosPhi, Math.sin(theta) * sinPhi);
      }

      positions[i * 3] = dir.x * radius;
      positions[i * 3 + 1] = dir.y * radius;
      positions[i * 3 + 2] = dir.z * radius;

      const color = sampleColor();
      const intensity = randomRange(this.rng, 0.5, 1.0) * (glint > 0.5 ? 1.6 : 1.0);
      colors[i * 3] = color.r * intensity;
      colors[i * 3 + 1] = color.g * intensity;
      colors[i * 3 + 2] = color.b * intensity;

      sizes[i] = size;
      seeds[i] = this.rng();
      glints[i] = glint;
    }

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('aColor', new BufferAttribute(colors, 3));
    geometry.setAttribute('aSize', new BufferAttribute(sizes, 1));
    geometry.setAttribute('aSeed', new BufferAttribute(seeds, 1));
    geometry.setAttribute('aGlint', new BufferAttribute(glints, 1));
    geometry.boundingSphere = new Sphere(new Vector3(), 10000);

    this.material = new ShaderMaterial({
      name: 'Atlas.Starfield',
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: 1 },
        uIntensity: { value: 1.55 },
      },
      vertexShader: starfieldVertexShader,
      fragmentShader: starfieldFragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: AdditiveBlending,
    });

    this.points = new Points(geometry, this.material);
    this.points.renderOrder = -100;
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  setPixelRatio(ratio: number): void {
    this.material.uniforms.uPixelRatio.value = ratio;
  }

  update(time: number): void {
    this.material.uniforms.uTime.value = time;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.material.dispose();
  }
}
