import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  LineBasicMaterial,
  LineSegments,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  Vector3,
} from 'three';
import { meteorFragmentShader, meteorVertexShader } from '../shaders/sky';
import { mulberry32, randomRange } from '../utils/math';

interface MeteorSlot {
  active: boolean;
  age: number;
  duration: number;
  start: Vector3;
  direction: Vector3;
  arc: Vector3;
  travel: number;
  trailLength: number;
  color: Color;
  seed: number;
}

const SLOT_COUNT = 3;
const TRAIL_POINTS = 38;

/**
 * Occasional meteors: a continuous GPU line for the streak, soft points for
 * the hot head and dusty sparks, and CPU updates for only three trails.
 */
export class Meteors {
  readonly points: Points;
  readonly lines: LineSegments;
  private readonly material: ShaderMaterial;
  private readonly lineMaterial: LineBasicMaterial;
  private readonly geometry: BufferGeometry;
  private readonly lineGeometry: BufferGeometry;
  private readonly positions: Float32Array;
  private readonly alphas: Float32Array;
  private readonly lineColors: Float32Array;
  private readonly slots: MeteorSlot[] = [];
  private readonly rng = mulberry32(0x3f1c);
  private readonly tints = ['#eafaff', '#a9e8ff', '#ffffff', '#ffd7a8', '#ffc4e4'];
  private nextSpawn = 1.4;
  private enabled = true;
  private readonly forward = new Vector3();
  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly head = new Vector3();
  private readonly scratch = new Vector3();

  constructor(scene: Scene) {
    const total = SLOT_COUNT * TRAIL_POINTS;
    this.positions = new Float32Array(total * 3);
    this.alphas = new Float32Array(total);
    this.lineColors = new Float32Array(total * 3);
    const sizes = new Float32Array(total);
    const colors = new Float32Array(total * 3);

    for (let slot = 0; slot < SLOT_COUNT; slot++) {
      const color = new Color('#dff7ff');
      this.slots.push({
        active: false,
        age: 0,
        duration: 1,
        start: new Vector3(),
        direction: new Vector3(1, 0, 0),
        arc: new Vector3(),
        travel: 600,
        trailLength: 260,
        color,
        seed: this.rng(),
      });

      for (let i = 0; i < TRAIL_POINTS; i++) {
        const f = i / (TRAIL_POINTS - 1);
        const index = slot * TRAIL_POINTS + i;
        sizes[index] = Math.max(0.5, 3.8 * (1 - f * 0.82));
        colors[index * 3] = color.r;
        colors[index * 3 + 1] = color.g;
        colors[index * 3 + 2] = color.b;
      }
    }

    const positionAttribute = new BufferAttribute(this.positions, 3);
    const alphaAttribute = new BufferAttribute(this.alphas, 1);
    const sizeAttribute = new BufferAttribute(sizes, 1);
    const colorAttribute = new BufferAttribute(colors, 3);

    this.geometry = new BufferGeometry();
    this.geometry.setAttribute('position', positionAttribute);
    this.geometry.setAttribute('aAlpha', alphaAttribute);
    this.geometry.setAttribute('aSize', sizeAttribute);
    this.geometry.setAttribute('aColor', colorAttribute);

    const indices: number[] = [];
    for (let slot = 0; slot < SLOT_COUNT; slot++) {
      for (let i = 0; i < TRAIL_POINTS - 1; i++) {
        indices.push(slot * TRAIL_POINTS + i, slot * TRAIL_POINTS + i + 1);
      }
    }

    this.lineGeometry = new BufferGeometry();
    this.lineGeometry.setAttribute('position', positionAttribute);
    this.lineGeometry.setAttribute('color', new BufferAttribute(this.lineColors, 3));
    this.lineGeometry.setIndex(indices);

    this.material = new ShaderMaterial({
      name: 'Atlas.Meteors',
      uniforms: {
        uPixelRatio: { value: 1 },
      },
      vertexShader: meteorVertexShader,
      fragmentShader: meteorFragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: AdditiveBlending,
    });

    this.lineMaterial = new LineBasicMaterial({
      name: 'Atlas.MeteorTrails',
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: AdditiveBlending,
    });

    this.points = new Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;

    this.lines = new LineSegments(this.lineGeometry, this.lineMaterial);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 3.9;

    scene.add(this.lines, this.points);
  }

  setPixelRatio(ratio: number): void {
    this.material.uniforms.uPixelRatio.value = ratio;
  }

  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    this.points.visible = enabled;
    this.lines.visible = enabled;
    if (!enabled) {
      for (const meteor of this.slots) meteor.active = false;
      for (let i = 0; i < SLOT_COUNT * TRAIL_POINTS; i++) {
        this.alphas[i] = 0;
        this.lineColors[i * 3] = 0;
        this.lineColors[i * 3 + 1] = 0;
        this.lineColors[i * 3 + 2] = 0;
      }
      (this.geometry.getAttribute('aAlpha') as BufferAttribute).needsUpdate = true;
      (this.lineGeometry.getAttribute('color') as BufferAttribute).needsUpdate = true;
    }
  }

  update(dt: number, camera: PerspectiveCamera): void {
    if (!this.enabled) return;
    this.nextSpawn -= dt;
    if (this.nextSpawn <= 0) {
      this.spawn(camera);
      this.nextSpawn = randomRange(this.rng, 5.5, 11.5);
      if (this.rng() > 0.86) this.nextSpawn = randomRange(this.rng, 1.6, 2.8);
    }

    for (let slot = 0; slot < SLOT_COUNT; slot++) {
      const meteor = this.slots[slot];
      if (!meteor.active) continue;
      meteor.age += dt;
      const t = meteor.age / meteor.duration;
      if (t >= 1) {
        meteor.active = false;
        this.clearSlot(slot);
        continue;
      }

      const env = Math.min(1, t / 0.12) * (1 - Math.min(1, Math.max(0, (t - 0.58) / 0.42)));
      const travelled = t * meteor.travel;
      this.head.copy(meteor.start).addScaledVector(meteor.direction, travelled);

      for (let i = 0; i < TRAIL_POINTS; i++) {
        const f = i / (TRAIL_POINTS - 1);
        const index = slot * TRAIL_POINTS + i;
        const trailFade = Math.pow(1 - f, 1.7);
        const jitter = Math.sin(t * 5.1 + meteor.seed * 21 + f * 6.0) * f * 2.0;

        this.scratch
          .copy(this.head)
          .addScaledVector(meteor.direction, -meteor.trailLength * f)
          .addScaledVector(meteor.arc, jitter * f);

        this.positions[index * 3] = this.scratch.x;
        this.positions[index * 3 + 1] = this.scratch.y;
        this.positions[index * 3 + 2] = this.scratch.z;
        this.alphas[index] = env * (i === 0 ? 1.0 : trailFade * 0.18);

        const lineIntensity = env * Math.pow(1 - f, 1.4) * 1.15;
        this.lineColors[index * 3] = meteor.color.r * lineIntensity;
        this.lineColors[index * 3 + 1] = meteor.color.g * lineIntensity;
        this.lineColors[index * 3 + 2] = meteor.color.b * lineIntensity;
      }
    }

    (this.geometry.getAttribute('position') as BufferAttribute).needsUpdate = true;
    (this.geometry.getAttribute('aAlpha') as BufferAttribute).needsUpdate = true;
    (this.lineGeometry.getAttribute('color') as BufferAttribute).needsUpdate = true;
  }

  private spawn(camera: PerspectiveCamera): void {
    let slot = this.slots.find((m) => !m.active);
    if (!slot) slot = this.slots[0];

    camera.updateMatrixWorld();
    this.forward.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
    this.right.set(1, 0, 0).applyQuaternion(camera.quaternion).normalize();
    this.up.set(0, 1, 0).applyQuaternion(camera.quaternion).normalize();

    const distance = randomRange(this.rng, 780, 1400);
    const screenX = randomRange(this.rng, -0.72, 0.72);
    const screenY = randomRange(this.rng, -0.52, 0.62);
    this.head
      .copy(camera.position)
      .addScaledVector(this.forward, distance)
      .addScaledVector(this.right, screenX * distance * 0.72)
      .addScaledVector(this.up, screenY * distance * 0.52);

    const angle = randomRange(this.rng, -Math.PI, Math.PI);
    const dir = this.scratch
      .copy(this.right)
      .multiplyScalar(Math.cos(angle))
      .addScaledVector(this.up, Math.sin(angle))
      .addScaledVector(this.forward, randomRange(this.rng, -0.1, 0.16))
      .normalize();

    slot.active = true;
    slot.age = randomRange(this.rng, 0.0, 0.06);
    slot.duration = randomRange(this.rng, 1.25, 2.4);
    slot.start.copy(this.head);
    slot.direction.copy(dir);
    slot.travel = randomRange(this.rng, 700, 1250);
    slot.trailLength = randomRange(this.rng, 140, 300);
    slot.arc.crossVectors(dir, this.forward).normalize();
    if (this.rng() > 0.7) slot.arc.negate();
    slot.seed = this.rng();
    slot.color.set(this.tints[Math.floor(this.rng() * this.tints.length)]);

    const sizes = this.geometry.getAttribute('aSize') as BufferAttribute;
    const colors = this.geometry.getAttribute('aColor') as BufferAttribute;
    const baseIndex = this.slots.indexOf(slot) * TRAIL_POINTS;
    const headSize = randomRange(this.rng, 2.7, 5.0);
    for (let i = 0; i < TRAIL_POINTS; i++) {
      const f = i / (TRAIL_POINTS - 1);
      sizes.setX(baseIndex + i, Math.max(0.5, headSize * (1 - f * 0.8)));
      colors.setXYZ(baseIndex + i, slot.color.r, slot.color.g, slot.color.b);
    }
    sizes.needsUpdate = true;
    colors.needsUpdate = true;
  }

  private clearSlot(slot: number): void {
    for (let i = 0; i < TRAIL_POINTS; i++) {
      const index = slot * TRAIL_POINTS + i;
      this.alphas[index] = 0;
      this.lineColors[index * 3] = 0;
      this.lineColors[index * 3 + 1] = 0;
      this.lineColors[index * 3 + 2] = 0;
    }
  }

  dispose(): void {
    this.geometry.dispose();
    this.lineGeometry.dispose();
    this.material.dispose();
    this.lineMaterial.dispose();
  }
}
