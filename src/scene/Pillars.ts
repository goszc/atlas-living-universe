import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  FrontSide,
  Group,
  LatheGeometry,
  Mesh,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from 'three';
import { PILLARS_ORIGIN } from '../data/regions';
import {
  pillarFragmentShader,
  pillarShellFragmentShader,
  pillarVertexShader,
} from '../shaders/pillars';
import { starfieldFragmentShader, starfieldVertexShader } from '../shaders/sky';
import { mulberry32, randomRange } from '../utils/math';

interface PillarConfig {
  x: number;
  z: number;
  height: number;
  radius: number;
  seed: number;
  lean: number;
  rotation: number;
  baseY?: number;
}

const PILLARS: PillarConfig[] = [
  { x: 0, z: 0, height: 400, radius: 72, seed: 0.37, lean: 0.05, rotation: 0.1 },
  { x: -155, z: -35, height: 315, radius: 52, seed: 1.21, lean: -0.12, rotation: 1.15 },
  { x: -295, z: 20, height: 185, radius: 58, seed: 4.1, lean: 0.1, rotation: 2.2 },
  { x: 165, z: 40, height: 270, radius: 50, seed: 2.33, lean: 0.15, rotation: -0.6 },
  { x: 285, z: -60, height: 158, radius: 32, seed: 3.8, lean: -0.08, rotation: 2.05 },
  { x: 72, z: -85, height: 220, radius: 28, seed: 5.3, lean: 0.22, rotation: 1.7 },
  { x: -38, z: -42, height: 170, radius: 21, seed: 6.7, lean: 0.12, rotation: 0.8, baseY: 235 },
  { x: 46, z: 24, height: 135, radius: 18, seed: 7.9, lean: -0.18, rotation: 2.6, baseY: 262 },
  { x: -9, z: 50, height: 120, radius: 16, seed: 8.4, lean: 0.24, rotation: 1.2, baseY: 278 },
];

function createPillarGeometry(height: number, radius: number, seed: number): LatheGeometry {
  const profile: Vector2[] = [];
  const steps = 58;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const baseFlare = 0.9 + 0.5 * Math.exp(-t * 9.0);
    const cap = t < 0.86 ? 1 : Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.86) / 0.14, 2)));
    const bulge = 0.82 + 0.18 * Math.sin(t * Math.PI * 1.25 + seed * 8.0) + 0.06 * Math.sin(t * Math.PI * 4.1 + seed * 13.0);
    const taper = 1 - 0.22 * t;
    const r = radius * baseFlare * taper * bulge * cap;
    profile.push(new Vector2(Math.max(r, 0.01), t * height));
  }
  return new LatheGeometry(profile, 72);
}

function createFlareTexture(): CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (context) {
    const g = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.06, 'rgba(255,249,226,0.95)');
    g.addColorStop(0.2, 'rgba(255,208,150,0.35)');
    g.addColorStop(0.55, 'rgba(255,150,100,0.05)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = g;
    context.fillRect(0, 0, size, size);
    context.globalCompositeOperation = 'lighter';
    context.translate(size / 2, size / 2);
    for (const angle of [0, Math.PI / 2]) {
      context.save();
      context.rotate(angle);
      const spike = context.createLinearGradient(-size / 2, 0, size / 2, 0);
      spike.addColorStop(0, 'rgba(255,255,255,0)');
      spike.addColorStop(0.48, 'rgba(255,245,220,0.3)');
      spike.addColorStop(0.5, 'rgba(255,255,255,0.85)');
      spike.addColorStop(0.52, 'rgba(255,245,220,0.3)');
      spike.addColorStop(1, 'rgba(255,255,255,0)');
      context.fillStyle = spike;
      context.fillRect(-size / 2, -1.2, size, 2.4);
      context.restore();
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function createGlowTexture(): CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (context) {
    const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.16, 'rgba(255,241,218,0.92)');
    gradient.addColorStop(0.42, 'rgba(255,184,120,0.3)');
    gradient.addColorStop(0.72, 'rgba(255,120,80,0.07)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/**
 * The Pillars of Creation, built as real displaced 3D dust columns and
 * surrounded by a newborn stellar cluster, gas shells and a protostellar jet.
 */
export class Pillars {
  readonly group = new Group();
  readonly center = new Vector3(PILLARS_ORIGIN.x, PILLARS_ORIGIN.y, PILLARS_ORIGIN.z);
  private readonly materials: ShaderMaterial[] = [];
  private readonly geometries: LatheGeometry[] = [];
  private readonly starsMaterial: ShaderMaterial;
  private readonly stars: Points;
  private readonly glowTexture: CanvasTexture;
  private readonly flareTexture: CanvasTexture;
  private readonly sprites: Sprite[] = [];
  private readonly rng = mulberry32(0x9a71c);
  private readonly cluster = new Vector3(
    PILLARS_ORIGIN.x - 80,
    PILLARS_ORIGIN.y + 560,
    PILLARS_ORIGIN.z - 300,
  );

  constructor(scene: Scene) {
    this.group.name = 'PillarsOfCreation';
    this.group.position.set(PILLARS_ORIGIN.x, PILLARS_ORIGIN.y, PILLARS_ORIGIN.z);
    scene.add(this.group);

    this.glowTexture = createGlowTexture();
    this.flareTexture = createFlareTexture();

    for (const config of PILLARS) {
      const geometry = createPillarGeometry(config.height, config.radius, config.seed);
      this.geometries.push(geometry);

      const coreMaterial = new ShaderMaterial({
        name: 'Atlas.PillarDust',
        uniforms: {
          uTime: { value: 0 },
          uSeed: { value: config.seed },
          uHeight: { value: config.height },
          uRadius: { value: config.radius },
          uLightPos: { value: this.cluster },
          uCoolPos: { value: new Vector3(PILLARS_ORIGIN.x + 480, PILLARS_ORIGIN.y + 140, PILLARS_ORIGIN.z - 620) },
          uCoolColor: { value: new Color('#69dfff') },
          uDustDark: { value: new Color('#120c0d') },
          uDustWarm: { value: new Color('#4a2e1f') },
          uRim: { value: new Color('#ffb46b') },
          uGlow: { value: new Color('#78e5ff') },
        },
        vertexShader: pillarVertexShader,
        fragmentShader: pillarFragmentShader,
        side: FrontSide,
      });
      this.materials.push(coreMaterial);

      const pillar = new Mesh(geometry, coreMaterial);
      pillar.rotation.y = config.rotation;
      pillar.rotation.z = config.lean;
      pillar.position.set(config.x, config.baseY ?? 0, config.z);
      pillar.renderOrder = 1;

      const shellMaterial = new ShaderMaterial({
        name: 'Atlas.PillarGlow',
        uniforms: {
          uTime: { value: 0 },
          uSeed: { value: config.seed },
          uHeight: { value: config.height },
          uRadius: { value: config.radius },
          uOpacity: { value: 1.55 },
          uRim: { value: new Color('#ffb46b') },
          uGlow: { value: new Color('#7de4ff') },
        },
        vertexShader: pillarVertexShader,
        fragmentShader: pillarShellFragmentShader,
        transparent: true,
        depthWrite: false,
        depthTest: true,
        blending: AdditiveBlending,
        side: DoubleSide,
      });
      this.materials.push(shellMaterial);

      const shell = new Mesh(geometry, shellMaterial);
      shell.position.copy(pillar.position);
      shell.rotation.copy(pillar.rotation);
      shell.scale.setScalar(1.085);
      shell.renderOrder = 3;
      this.group.add(pillar, shell);

      const tipY = (config.baseY ?? 0) + config.height;
      this.addSprite(new Vector3(config.x, tipY + 6, config.z), config.height > 400 ? 120 : 46, config.seed > 5 ? '#bdf4ff' : '#ffd39b', config.height > 400 ? 0.55 : 0.35);
    }

    // The newborn cluster behind the pillars (local to the group).
    const clusterLocal = this.cluster.clone().sub(this.center);
    this.addSprite(clusterLocal.clone(), 280, '#ffd6a0', 0.5);
    const flare = new Sprite(new SpriteMaterial({ map: this.flareTexture, color: new Color('#fff2d2'), transparent: true, opacity: 0.65, blending: AdditiveBlending, depthWrite: false, depthTest: true }));
    flare.position.copy(clusterLocal).add(new Vector3(-10, 12, 8));
    flare.scale.setScalar(260);
    flare.renderOrder = 5;
    this.group.add(flare);
    this.sprites.push(flare);
    this.addSprite(clusterLocal.clone().add(new Vector3(120, -80, 70)), 240, '#9cecff', 0.3);
    this.addSprite(new Vector3(280, 430, -220), 160, '#ffbd82', 0.35);

    const starCount = 240;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const sizes = new Float32Array(starCount);
    const seeds = new Float32Array(starCount);
    const glints = new Float32Array(starCount);
    const warm = new Color('#ffd9a6');
    const cool = new Color('#a5edff');
    const white = new Color('#ffffff');

    for (let i = 0; i < starCount; i++) {
      const spread = 340;
      positions[i * 3] = this.cluster.x - PILLARS_ORIGIN.x + (this.rng() + this.rng() + this.rng() - 1.5) * spread;
      positions[i * 3 + 1] = this.cluster.y - PILLARS_ORIGIN.y + (this.rng() + this.rng() - 1) * spread * 0.55;
      positions[i * 3 + 2] = this.cluster.z - PILLARS_ORIGIN.z + (this.rng() + this.rng() - 1) * spread * 0.8;

      const color = this.rng() > 0.72 ? cool : this.rng() > 0.45 ? warm : white;
      const brightness = randomRange(this.rng, 0.5, 1.3);
      colors[i * 3] = color.r * brightness;
      colors[i * 3 + 1] = color.g * brightness;
      colors[i * 3 + 2] = color.b * brightness;
      sizes[i] = randomRange(this.rng, 1.0, 4.0);
      seeds[i] = this.rng();
      glints[i] = this.rng() > 0.85 ? 1 : 0;
    }

    const starGeometry = new BufferGeometry();
    starGeometry.setAttribute('position', new BufferAttribute(positions, 3));
    starGeometry.setAttribute('aColor', new BufferAttribute(colors, 3));
    starGeometry.setAttribute('aSize', new BufferAttribute(sizes, 1));
    starGeometry.setAttribute('aSeed', new BufferAttribute(seeds, 1));
    starGeometry.setAttribute('aGlint', new BufferAttribute(glints, 1));

    this.starsMaterial = new ShaderMaterial({
      name: 'Atlas.NurseryStars',
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: 1 },
        uIntensity: { value: 1.7 },
      },
      vertexShader: starfieldVertexShader,
      fragmentShader: starfieldFragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: AdditiveBlending,
    });
    this.stars = new Points(starGeometry, this.starsMaterial);
    this.stars.frustumCulled = false;
    this.stars.renderOrder = 5;
    this.group.add(this.stars);
  }

  private addSprite(position: Vector3, scale: number, color: string, opacity: number): void {
    const material = new SpriteMaterial({
      map: this.glowTexture,
      color: new Color(color),
      transparent: true,
      opacity,
      blending: AdditiveBlending,
      depthWrite: false,
      depthTest: true,
    });
    const sprite = new Sprite(material);
    sprite.position.copy(position);
    sprite.scale.setScalar(scale);
    sprite.renderOrder = 4;
    this.group.add(sprite);
    this.sprites.push(sprite);
  }

  update(time: number, camera: PerspectiveCamera, pixelRatio: number): void {
    for (const material of this.materials) {
      material.uniforms.uTime.value = time;
    }
    this.starsMaterial.uniforms.uTime.value = time;
    this.starsMaterial.uniforms.uPixelRatio.value = pixelRatio;
    void camera;
  }

  dispose(): void {
    this.geometries.forEach((geometry) => geometry.dispose());
    this.materials.forEach((material) => material.dispose());
    this.stars.geometry.dispose();
    this.starsMaterial.dispose();
    this.sprites.forEach((sprite) => (sprite.material as SpriteMaterial).dispose());
    this.glowTexture.dispose();
    this.flareTexture.dispose();
  }
}
