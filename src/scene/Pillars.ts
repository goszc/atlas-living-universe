import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  ClampToEdgeWrapping,
  Color,
  DoubleSide,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Scene,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Texture,
  Vector3,
} from 'three';
import { PILLARS_ORIGIN } from '../data/regions';
import { starfieldFragmentShader, starfieldVertexShader } from '../shaders/sky';
import { mulberry32, randomRange } from '../utils/math';

interface PillarShape {
  cx: number;
  top: number;
  bottom: number;
  half: number;
  lean: number;
  seed: number;
  lit: number;
}

/**
 * The silhouette is composed in texture space: three tall columns, two
 * satellites and a handful of finger-like crowns. Keeping the shape in a
 * painted alpha map gives clean, eroded edges that never read as stone.
 */
const SHAPES: PillarShape[] = [
  { cx: 0.5, top: 0.27, bottom: 1.02, half: 0.12, lean: 0.008, seed: 0.17, lit: 1.0 },
  { cx: 0.29, top: 0.33, bottom: 1.02, half: 0.1, lean: -0.012, seed: 0.41, lit: 0.72 },
  { cx: 0.712, top: 0.34, bottom: 1.02, half: 0.095, lean: 0.016, seed: 0.63, lit: 0.92 },
  { cx: 0.115, top: 0.33, bottom: 1.0, half: 0.064, lean: 0.004, seed: 0.83, lit: 0.5 },
  { cx: 0.885, top: 0.32, bottom: 1.0, half: 0.062, lean: -0.01, seed: 0.97, lit: 0.66 },
  // Eroded finger crowns on the central column.
  { cx: 0.452, top: -0.06, bottom: 0.37, half: 0.03, lean: -0.012, seed: 1.21, lit: 1.0 },
  { cx: 0.548, top: -0.04, bottom: 0.36, half: 0.027, lean: 0.014, seed: 1.37, lit: 0.95 },
  { cx: 0.508, top: -0.08, bottom: 0.29, half: 0.02, lean: 0.004, seed: 1.53, lit: 1.0 },
];

const TEXTURE_WIDTH = 1024;
const TEXTURE_HEIGHT = 640;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function createPillarTexture(noise: Texture): CanvasTexture {
  const source = noise.image as { data?: Uint8Array; width?: number; height?: number } | undefined;
  const noiseData = source?.data;
  const noiseSize = source?.width ?? 256;

  const sampleNoise = (u: number, v: number, channel: number): number => {
    if (!noiseData) return 0.5;
    const wrap = (value: number): number => ((value % 1) + 1) % 1;
    const x = wrap(u) * noiseSize;
    const y = wrap(v) * noiseSize;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const x1 = (x0 + 1) % noiseSize;
    const y1 = (y0 + 1) % noiseSize;
    const fx = x - x0;
    const fy = y - y0;
    const i00 = (y0 * noiseSize + x0) * 4 + channel;
    const i10 = (y0 * noiseSize + x1) * 4 + channel;
    const i01 = (y1 * noiseSize + x0) * 4 + channel;
    const i11 = (y1 * noiseSize + x1) * 4 + channel;
    const top = noiseData[i00] * (1 - fx) + noiseData[i10] * fx;
    const bottom = noiseData[i01] * (1 - fx) + noiseData[i11] * fx;
    return (top * (1 - fy) + bottom * fy) / 255;
  };

  const canvas = document.createElement('canvas');
  canvas.width = TEXTURE_WIDTH;
  canvas.height = TEXTURE_HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) {
    const empty = new CanvasTexture(canvas);
    empty.colorSpace = SRGBColorSpace;
    return empty;
  }

  const image = context.createImageData(TEXTURE_WIDTH, TEXTURE_HEIGHT);
  const data = image.data;
  const warm = [255, 171, 101];
  const cool = [104, 202, 255];

  for (let y = 0; y < TEXTURE_HEIGHT; y++) {
    const v = y / (TEXTURE_HEIGHT - 1);
    for (let x = 0; x < TEXTURE_WIDTH; x++) {
      const u = x / (TEXTURE_WIDTH - 1);

      let bestAlpha = 0;
      let bestDistance = 1;
      let bestHeight = 0;
      let bestSide = 0;
      let bestLit = 0;
      let halo = 0;

      for (const shape of SHAPES) {
        if (v < shape.top - 0.05 || v > shape.bottom) continue;
        const t = Math.min(1, Math.max(0, (v - shape.top) / (shape.bottom - shape.top)));
        const width = shape.half * (0.1 + 0.9 * Math.pow(t, 0.92));
        const wobble =
          (sampleNoise(u * 2.6 + shape.seed, v * 2.0, 0) - 0.5) * 0.02 +
          (sampleNoise(u * 5.4 + shape.seed * 2.0, v * 3.8, 1) - 0.5) * 0.006;
        const center = shape.cx + shape.lean * t + wobble;
        const dx = u - center;
        const distance = Math.abs(dx) / Math.max(width, 0.001);

        const rough =
          (sampleNoise(u * 7.0 + shape.seed * 3.0, v * 5.0, 1) - 0.5) * 0.34 +
          (sampleNoise(u * 15.0 + shape.seed * 5.0, v * 10.0, 2) - 0.5) * 0.1;
        const shaped = distance + rough * 0.28;

        let alpha = smoothstep(1.0, 0.58, shaped);
        alpha *= smoothstep(0.0, 0.055, t);
        alpha *= 1 - smoothstep(0.975, 1.02, t);

        const erosion =
          sampleNoise(u * 8.0 + shape.seed * 4.0, v * 6.0 + 0.3, 2) * 0.62 +
          sampleNoise(u * 21.0 + shape.seed, v * 15.0, 3) * 0.38;
        alpha *= 0.62 + 0.38 * smoothstep(0.27, 0.6, erosion);

        const shapeHalo = (1 - smoothstep(0.7, 1.55, shaped)) * 0.1;
        halo = Math.max(halo, shapeHalo);

        if (alpha > bestAlpha) {
          bestAlpha = alpha;
          bestDistance = distance;
          bestHeight = t;
          bestSide = dx >= 0 ? 1 : 0;
          bestLit = shape.lit;
        }
      }

      const index = (y * TEXTURE_WIDTH + x) * 4;
      if (bestAlpha <= 0.002 && halo <= 0.002) {
        data[index] = 0;
        data[index + 1] = 0;
        data[index + 2] = 0;
        data[index + 3] = 0;
        continue;
      }

      const grain = sampleNoise(u * 23.0 + 0.37, v * 17.0 + 0.11, 3);
      const striation =
        sampleNoise(u * 30.0, v * 11.0, 0) * 0.55 +
        sampleNoise(u * 61.0, v * 24.0, 1) * 0.45;
      const shade = 0.4 + 0.6 * striation;
      const body = [
        48 * shade + 9 + grain * 3,
        31 * shade + 5 + grain * 2,
        22 * shade + 4 + grain * 2,
      ];

      const rim = smoothstep(0.52, 0.99, bestDistance) * (0.4 + 0.6 * smoothstep(0.0, 0.6, bestHeight));
      const topCap =
        smoothstep(0.2, 0.0, bestHeight) *
        smoothstep(0.45, 0.95, bestDistance) *
        (0.35 + 0.65 * bestLit);
      const warmAmount = rim * (bestSide ? 0.82 : 0.26) * (0.55 + 0.45 * bestLit);
      const coolAmount = rim * (bestSide ? 0.1 : 0.34);

      const red = body[0] + warm[0] * warmAmount + cool[0] * coolAmount + warm[0] * topCap * 0.55;
      const green = body[1] + warm[1] * warmAmount + cool[1] * coolAmount + warm[1] * topCap * 0.55;
      const blue = body[2] + warm[2] * warmAmount + cool[2] * coolAmount + warm[2] * topCap * 0.55;

      const haloColor = [122, 66, 96];
      const alpha = Math.min(0.96, bestAlpha * 1.02 + halo * (1 - bestAlpha));
      const haloWeight = halo * (1 - bestAlpha);
      const total = Math.max(0.0001, alpha);
      data[index] = Math.min(255, (red * bestAlpha + haloColor[0] * haloWeight) / total);
      data[index + 1] = Math.min(255, (green * bestAlpha + haloColor[1] * haloWeight) / total);
      data[index + 2] = Math.min(255, (blue * bestAlpha + haloColor[2] * haloWeight) / total);
      data[index + 3] = Math.round(alpha * 255);
    }
  }

  context.putImageData(image, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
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

/**
 * The Pillars — a star-forming nursery rendered as a soft, eroded dust matte
 * with a luminous newborn cluster. The billboard layers are camera-facing so
 * the formation always presents its iconic silhouette, while the gas, stars
 * and flare keep the region alive.
 */
export class Pillars {
  readonly group = new Group();
  readonly center = new Vector3(PILLARS_ORIGIN.x, PILLARS_ORIGIN.y, PILLARS_ORIGIN.z);
  private readonly sheetMaterials: MeshBasicMaterial[] = [];
  private readonly starsMaterial: ShaderMaterial;
  private readonly stars: Points;
  private readonly glowTexture: CanvasTexture;
  private readonly flareTexture: CanvasTexture;
  private readonly pillarTexture: CanvasTexture;
  private readonly sprites: Sprite[] = [];
  private readonly rng = mulberry32(0x9a71c);
  private readonly cluster = new Vector3(
    PILLARS_ORIGIN.x - 40,
    PILLARS_ORIGIN.y + 610,
    PILLARS_ORIGIN.z - 240,
  );

  constructor(scene: Scene, noise: Texture) {
    this.group.name = 'PillarsOfCreation';
    this.group.position.set(PILLARS_ORIGIN.x, PILLARS_ORIGIN.y, PILLARS_ORIGIN.z);
    scene.add(this.group);

    this.glowTexture = createGlowTexture();
    this.flareTexture = createFlareTexture();
    this.pillarTexture = createPillarTexture(noise);

    const plane = new PlaneGeometry(1, 1);

    const frontMaterial = new MeshBasicMaterial({
      map: this.pillarTexture,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      depthTest: true,
      side: DoubleSide,
      toneMapped: true,
    });
    const frontSheet = new Mesh(plane, frontMaterial);
    frontSheet.position.set(0, 150, 0);
    frontSheet.scale.set(1520, 790, 1);
    frontSheet.frustumCulled = false;
    frontSheet.renderOrder = 3;
    this.group.add(frontSheet);
    this.sheetMaterials.push(frontMaterial);

    const clusterLocal = this.cluster.clone().sub(this.center);
    this.addSprite(new Vector3(0, 330, -190), 1150, '#ff8f6e', 0.16);
    this.addSprite(new Vector3(-380, 180, -160), 720, '#8a63ff', 0.13);
    this.addSprite(clusterLocal.clone(), 320, '#ffd6a0', 0.5);
    this.addSprite(clusterLocal.clone().add(new Vector3(120, -70, 60)), 210, '#9cecff', 0.24);

    const flare = new Sprite(
      new SpriteMaterial({
        map: this.flareTexture,
        color: new Color('#fff2d2'),
        transparent: true,
        opacity: 0.62,
        blending: AdditiveBlending,
        depthWrite: false,
        depthTest: true,
      }),
    );
    flare.position.copy(clusterLocal).add(new Vector3(-8, 10, 6));
    flare.scale.setScalar(210);
    flare.renderOrder = 5;
    this.group.add(flare);
    this.sprites.push(flare);

    const starCount = 300;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const sizes = new Float32Array(starCount);
    const seeds = new Float32Array(starCount);
    const glints = new Float32Array(starCount);
    const warmStar = new Color('#ffd9a6');
    const coolStar = new Color('#a5edff');
    const white = new Color('#ffffff');

    for (let i = 0; i < starCount; i++) {
      const spread = 330;
      positions[i * 3] = clusterLocal.x + (this.rng() + this.rng() + this.rng() - 1.5) * spread;
      positions[i * 3 + 1] = clusterLocal.y + (this.rng() + this.rng() - 1) * spread * 0.5;
      positions[i * 3 + 2] = clusterLocal.z + (this.rng() + this.rng() - 1) * spread * 0.8;

      const color = this.rng() > 0.72 ? coolStar : this.rng() > 0.45 ? warmStar : white;
      const brightness = randomRange(this.rng, 0.5, 1.3);
      colors[i * 3] = color.r * brightness;
      colors[i * 3 + 1] = color.g * brightness;
      colors[i * 3 + 2] = color.b * brightness;
      sizes[i] = randomRange(this.rng, 1.0, 3.6);
      seeds[i] = this.rng();
      glints[i] = this.rng() > 0.86 ? 1 : 0;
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
        uIntensity: { value: 1.6 },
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
    sprite.renderOrder = 2;
    this.group.add(sprite);
    this.sprites.push(sprite);
  }

  update(time: number, camera: PerspectiveCamera, pixelRatio: number): void {
    // The matte always faces the observer so the silhouette stays intact.
    this.group.rotation.y = Math.atan2(
      camera.position.x - this.group.position.x,
      camera.position.z - this.group.position.z,
    );
    this.starsMaterial.uniforms.uTime.value = time;
    this.starsMaterial.uniforms.uPixelRatio.value = pixelRatio;
  }

  dispose(): void {
    this.sheetMaterials.forEach((material) => material.dispose());
    this.stars.geometry.dispose();
    this.starsMaterial.dispose();
    this.sprites.forEach((sprite) => (sprite.material as SpriteMaterial).dispose());
    this.pillarTexture.dispose();
    this.glowTexture.dispose();
    this.flareTexture.dispose();
  }
}
