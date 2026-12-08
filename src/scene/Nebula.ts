import {
  AdditiveBlending,
  Color,
  DoubleSide,
  Group,
  InstancedMesh,
  Mesh,
  NormalBlending,
  Object3D,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Texture,
  Vector2,
} from 'three';
import {
  bokehFragmentShader,
  bokehVertexShader,
  nebulaDustFragmentShader,
  nebulaFragmentShader,
  nebulaVertexShader,
} from '../shaders/nebula';
import { mulberry32, randomRange } from '../utils/math';

type Vec3 = [number, number, number];
type Palette = [string, string, string];

interface CloudConfig {
  position: Vec3;
  size: [number, number];
  palette: Palette;
  seed: number;
  opacity: number;
  threshold: number;
  gain: number;
  rotation: number;
  drift: [number, number];
  scale: [number, number];
}

interface DustConfig {
  position: Vec3;
  size: [number, number];
  colors: [string, string];
  opacity: number;
  rotation: number;
  scale: [number, number];
  drift: [number, number];
  seed: number;
}

const GLOW_CLOUDS: CloudConfig[] = [
  {
    position: [-640, 230, -2010],
    size: [2050, 1420],
    palette: ['#ff2f9c', '#8b3cff', '#ff8fd0'],
    seed: 1.17,
    opacity: 0.3,
    threshold: 0.34,
    gain: 1.5,
    rotation: 0.2,
    drift: [1.0, -0.3],
    scale: [2.0, 1.35],
  },
  {
    position: [-180, 360, -2380],
    size: [2250, 1500],
    palette: ['#2450ff', '#43d9ff', '#b7f4ff'],
    seed: 2.41,
    opacity: 0.23,
    threshold: 0.36,
    gain: 1.45,
    rotation: -0.34,
    drift: [0.7, 0.2],
    scale: [1.8, 1.2],
  },
  {
    position: [190, 70, -2520],
    size: [1950, 1180],
    palette: ['#2ca9ff', '#0a4cff', '#a0f6ff'],
    seed: 3.73,
    opacity: 0.17,
    threshold: 0.4,
    gain: 1.4,
    rotation: 0.55,
    drift: [-0.4, 0.3],
    scale: [1.7, 1.05],
  },
  {
    position: [-1240, 30, -2180],
    size: [1850, 1360],
    palette: ['#4a0d8c', '#ff3fb4', '#a26bff'],
    seed: 4.11,
    opacity: 0.26,
    threshold: 0.36,
    gain: 1.4,
    rotation: 0.85,
    drift: [0.3, -0.25],
    scale: [1.5, 1.15],
  },
  {
    position: [380, 420, -1620],
    size: [1050, 760],
    palette: ['#b13a2a', '#ff9a4b', '#ffd2a1'],
    seed: 5.27,
    opacity: 0.13,
    threshold: 0.38,
    gain: 1.3,
    rotation: -0.7,
    drift: [0.2, 0.4],
    scale: [1.2, 0.9],
  },
  {
    position: [-760, 180, -1420],
    size: [1180, 760],
    palette: ['#ff3ba8', '#1e8cff', '#c58bff'],
    seed: 6.61,
    opacity: 0.19,
    threshold: 0.37,
    gain: 1.35,
    rotation: -0.12,
    drift: [-0.3, -0.2],
    scale: [1.35, 0.9],
  },
  {
    position: [-320, -400, -2250],
    size: [1900, 900],
    palette: ['#0c3bff', '#3cbff5', '#6e75ff'],
    seed: 7.19,
    opacity: 0.14,
    threshold: 0.4,
    gain: 1.25,
    rotation: 0.4,
    drift: [-0.2, 0.15],
    scale: [1.7, 0.85],
  },
  {
    position: [760, 300, -2650],
    size: [2200, 1450],
    palette: ['#4d1a95', '#b84aff', '#ff7ad0'],
    seed: 8.23,
    opacity: 0.11,
    threshold: 0.42,
    gain: 1.15,
    rotation: 0.1,
    drift: [0.35, 0.1],
    scale: [1.9, 1.2],
  },
  {
    position: [-1660, 280, -2580],
    size: [1900, 1300],
    palette: ['#8b1674', '#ff3d9b', '#6e5bff'],
    seed: 9.37,
    opacity: 0.13,
    threshold: 0.4,
    gain: 1.2,
    rotation: -0.4,
    drift: [0.5, 0.0],
    scale: [1.6, 1.1],
  },
  {
    position: [-430, 640, -2820],
    size: [2700, 1500],
    palette: ['#15206e', '#2f4de0', '#3f8cff'],
    seed: 10.53,
    opacity: 0.1,
    threshold: 0.42,
    gain: 1.1,
    rotation: 0.3,
    drift: [-0.1, 0.2],
    scale: [2.2, 1.2],
  },
  {
    position: [-690, 270, -1810],
    size: [520, 390],
    palette: ['#ff7bd1', '#ff2f9c', '#fff1fb'],
    seed: 11.77,
    opacity: 0.24,
    threshold: 0.4,
    gain: 2.2,
    rotation: 0.2,
    drift: [0.4, 0.1],
    scale: [0.8, 0.6],
  },
  {
    position: [-390, 300, -1780],
    size: [420, 320],
    palette: ['#45e2ff', '#1a7dff', '#d7ffff'],
    seed: 12.31,
    opacity: 0.18,
    threshold: 0.44,
    gain: 1.8,
    rotation: -0.6,
    drift: [0.2, 0.15],
    scale: [0.7, 0.5],
  },
  {
    position: [180, 110, -760],
    size: [980, 720],
    palette: ['#ff4b9f', '#7731ff', '#ffb7e6'],
    seed: 13.43,
    opacity: 0.075,
    threshold: 0.39,
    gain: 1.1,
    rotation: 0.33,
    drift: [0.1, 0.1],
    scale: [1.2, 0.85],
  },
  {
    position: [-1040, 470, -430],
    size: [1120, 760],
    palette: ['#2e7bff', '#0f1e70', '#8fd6ff'],
    seed: 14.89,
    opacity: 0.055,
    threshold: 0.42,
    gain: 1.0,
    rotation: 0.8,
    drift: [-0.1, 0.05],
    scale: [1.3, 0.9],
  },
  {
    position: [620, -260, -520],
    size: [1380, 900],
    palette: ['#7a2bff', '#ff3c9d', '#582cbb'],
    seed: 15.13,
    opacity: 0.06,
    threshold: 0.43,
    gain: 1.0,
    rotation: -0.5,
    drift: [0.15, -0.1],
    scale: [1.5, 0.9],
  },
  {
    position: [-160, 20, -1050],
    size: [900, 620],
    palette: ['#ff8c42', '#c12578', '#ffd3a0'],
    seed: 16.71,
    opacity: 0.055,
    threshold: 0.43,
    gain: 1.1,
    rotation: 0.15,
    drift: [0.1, 0.2],
    scale: [1.1, 0.8],
  },
  {
    position: [1250, 40, -1980],
    size: [1500, 1150],
    palette: ['#ffb45c', '#ff5f9e', '#5fe0ff'],
    seed: 41.7,
    opacity: 0.2,
    threshold: 0.36,
    gain: 1.4,
    rotation: 0.42,
    drift: [0.12, 0.06],
    scale: [1.6, 1.2],
  },
  {
    position: [1820, 260, -2000],
    size: [1200, 950],
    palette: ['#35d3ff', '#7c62ff', '#ffd6a1'],
    seed: 42.9,
    opacity: 0.14,
    threshold: 0.39,
    gain: 1.3,
    rotation: -0.3,
    drift: [0.08, 0.04],
    scale: [1.4, 1.05],
  },
  {
    position: [1300, -190, -1800],
    size: [1300, 950],
    palette: ['#ff9a4a', '#ffd7a0', '#39cfe8'],
    seed: 46.1,
    opacity: 0.17,
    threshold: 0.37,
    gain: 1.35,
    rotation: -0.25,
    drift: [0.06, 0.03],
    scale: [1.4, 1.0],
  },
  {
    position: [1100, -170, -1850],
    size: [950, 850],
    palette: ['#ff7a3c', '#ffcf8f', '#b04cff'],
    seed: 44.3,
    opacity: 0.13,
    threshold: 0.4,
    gain: 1.25,
    rotation: 0.6,
    drift: [0.05, 0.08],
    scale: [1.1, 0.95],
  },
];

const DUST_CLOUDS: DustConfig[] = [
  {
    position: [-690, 220, -1800],
    size: [1560, 600],
    colors: ['#04030a', '#1e0d33'],
    opacity: 0.52,
    rotation: 0.16,
    scale: [1.5, 0.55],
    drift: [0.1, -0.05],
    seed: 21.1,
  },
  {
    position: [-280, 330, -2060],
    size: [1180, 520],
    colors: ['#03040c', '#160c2c'],
    opacity: 0.36,
    rotation: -0.42,
    scale: [1.2, 0.5],
    drift: [0.08, 0.04],
    seed: 22.7,
  },
  {
    position: [120, 0, -1880],
    size: [1420, 560],
    colors: ['#04040c', '#0e1733'],
    opacity: 0.32,
    rotation: 0.27,
    scale: [1.4, 0.5],
    drift: [-0.1, 0.06],
    seed: 23.9,
  },
  {
    position: [-1230, -120, -2330],
    size: [1600, 640],
    colors: ['#03030a', '#170b30'],
    opacity: 0.42,
    rotation: 0.65,
    scale: [1.5, 0.6],
    drift: [0.12, 0.03],
    seed: 24.3,
  },
  {
    position: [-520, 440, -1580],
    size: [940, 420],
    colors: ['#04030b', '#1a0d2f'],
    opacity: 0.28,
    rotation: -0.18,
    scale: [1.0, 0.45],
    drift: [0.06, 0.09],
    seed: 25.4,
  },
  {
    position: [-905, 150, -1310],
    size: [1400, 780],
    colors: ['#010104', '#07030d'],
    opacity: 0.55,
    rotation: -0.15,
    scale: [1.5, 0.72],
    drift: [0.03, 0.01],
    seed: 33.9,
  },
  {
    position: [-790, 175, -1490],
    size: [1750, 980],
    colors: ['#010105', '#090412'],
    opacity: 0.82,
    rotation: 0.21,
    scale: [1.85, 0.82],
    drift: [0.04, 0.02],
    seed: 31.7,
  },
  {
    position: [1300, -40, -1950],
    size: [1700, 1200],
    colors: ['#010104', '#0c0612'],
    opacity: 0.58,
    rotation: 0.18,
    scale: [1.7, 1.0],
    drift: [0.03, 0.02],
    seed: 51.2,
  },
  {
    position: [1650, -285, -1330],
    size: [4200, 1800],
    colors: ['#0a0607', '#2a1712'],
    opacity: 0.32,
    rotation: -0.08,
    scale: [2.2, 1.0],
    drift: [0.015, 0.008],
    seed: 53.6,
  },
  {
    position: [1550, -120, -1400],
    size: [900, 650],
    colors: ['#020207', '#120b1c'],
    opacity: 0.18,
    rotation: -0.3,
    scale: [1.0, 0.7],
    drift: [0.02, 0.01],
    seed: 52.8,
  },
];

const BOKEH_PALETTE = ['#ff6ec7', '#ff3fa4', '#61d6ff', '#3b7bff', '#b06bff', '#ffc28a'];

export class Nebula {
  readonly group = new Group();
  private readonly glowMeshes: Mesh[] = [];
  private readonly dustMeshes: Mesh[] = [];
  private readonly bokeh: InstancedMesh;
  private readonly bokehMaterial: ShaderMaterial;
  private readonly fullBokehCount: number;
  private readonly rng = mulberry32(0x77ab3);

  constructor(scene: Scene, noise: Texture, bokehCount: number) {
    this.group.name = 'Nebula';
    scene.add(this.group);

    const plane = new PlaneGeometry(1, 1);

    for (const config of GLOW_CLOUDS) {
      const material = new ShaderMaterial({
        name: 'Atlas.NebulaCloud',
        uniforms: {
          uNoise: { value: noise },
          uTime: { value: 0 },
          uSeed: { value: config.seed },
          uOpacity: { value: config.opacity },
          uGain: { value: config.gain },
          uThreshold: { value: config.threshold },
          uRotation: { value: config.rotation },
          uScale: { value: new Vector2(config.scale[0], config.scale[1]) },
          uDrift: { value: new Vector2(config.drift[0], config.drift[1]) },
          uColorA: { value: new Color(config.palette[0]) },
          uColorB: { value: new Color(config.palette[1]) },
          uColorC: { value: new Color(config.palette[2]) },
          uSize: { value: new Vector2(config.size[0], config.size[1]) },
        },
        vertexShader: nebulaVertexShader,
        fragmentShader: nebulaFragmentShader,
        transparent: true,
        depthWrite: false,
        depthTest: true,
        blending: AdditiveBlending,
        side: DoubleSide,
        fog: false,
      });

      const mesh = new Mesh(plane, material);
      mesh.position.set(...config.position);
      mesh.frustumCulled = false;
      mesh.renderOrder = -20 + this.glowMeshes.length * 0.01;
      this.group.add(mesh);
      this.glowMeshes.push(mesh);
    }

    for (const config of DUST_CLOUDS) {
      const material = new ShaderMaterial({
        name: 'Atlas.NebulaDust',
        uniforms: {
          uNoise: { value: noise },
          uTime: { value: 0 },
          uSeed: { value: config.seed },
          uOpacity: { value: config.opacity },
          uRotation: { value: config.rotation },
          uScale: { value: new Vector2(config.scale[0], config.scale[1]) },
          uDrift: { value: new Vector2(config.drift[0], config.drift[1]) },
          uColorA: { value: new Color(config.colors[0]) },
          uColorB: { value: new Color(config.colors[1]) },
          uSize: { value: new Vector2(config.size[0], config.size[1]) },
        },
        vertexShader: nebulaVertexShader,
        fragmentShader: nebulaDustFragmentShader,
        transparent: true,
        depthWrite: false,
        depthTest: true,
        blending: NormalBlending,
        side: DoubleSide,
        fog: false,
      });

      const mesh = new Mesh(plane, material);
      mesh.position.set(...config.position);
      mesh.frustumCulled = false;
      mesh.renderOrder = 1;
      this.group.add(mesh);
      this.dustMeshes.push(mesh);
    }

    this.bokehMaterial = new ShaderMaterial({
      name: 'Atlas.NebulaBokeh',
      uniforms: {
        uNoise: { value: noise },
        uTime: { value: 0 },
        uPixelRatio: { value: 1 },
        uMouse: { value: new Vector2() },
        uOpacity: { value: 0.55 },
      },
      vertexShader: bokehVertexShader,
      fragmentShader: bokehFragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: AdditiveBlending,
      side: DoubleSide,
    });

    this.fullBokehCount = bokehCount;
    this.bokeh = new InstancedMesh(new PlaneGeometry(1, 1), this.bokehMaterial, bokehCount);
    this.bokeh.frustumCulled = false;
    this.bokeh.renderOrder = 3;
    this.populateBokeh();
    this.group.add(this.bokeh);

    this.setQuality('high');
  }

  private populateBokeh(): void {
    const dummy = new Object3D();
    const color = new Color();

    for (let i = 0; i < this.fullBokehCount; i++) {
      const cluster = this.rng();
      let x: number, y: number, z: number;

      if (cluster < 0.68) {
        const theta = this.rng() * Math.PI * 2;
        const radius = Math.sqrt(this.rng()) * 1050;
        x = -560 + Math.cos(theta) * radius;
        y = 210 + Math.sin(theta) * radius * 0.38;
        z = -1940 + (this.rng() - 0.5) * 780;
      } else if (cluster < 0.86) {
        x = randomRange(this.rng, -1100, -300);
        y = randomRange(this.rng, -80, 420);
        z = randomRange(this.rng, -1050, -520);
      } else if (cluster < 0.96) {
        x = randomRange(this.rng, -900, 500);
        y = randomRange(this.rng, -300, 500);
        z = randomRange(this.rng, -3100, -2200);
      } else {
        x = randomRange(this.rng, -1000, 700);
        y = randomRange(this.rng, -350, 450);
        z = randomRange(this.rng, -700, 100);
      }

      dummy.position.set(x, y, z);
      const size = randomRange(this.rng, 2.5, 13) * (this.rng() > 0.9 ? 1.7 : 1.0);
      dummy.scale.setScalar(size);
      dummy.rotation.z = this.rng() * Math.PI * 2;
      dummy.updateMatrix();
      this.bokeh.setMatrixAt(i, dummy.matrix);

      const hex = BOKEH_PALETTE[Math.floor(this.rng() * BOKEH_PALETTE.length)];
      color.set(hex);
      const intensity = randomRange(this.rng, 0.45, 1.1);
      color.multiplyScalar(intensity);
      this.bokeh.setColorAt(i, color);
    }

    this.bokeh.instanceMatrix.needsUpdate = true;
    if (this.bokeh.instanceColor) this.bokeh.instanceColor.needsUpdate = true;
  }

  setQuality(quality: 'high' | 'balanced' | 'low'): void {
    const hideFactor = quality === 'low' ? 0.5 : quality === 'balanced' ? 0.8 : 1;
    this.glowMeshes.forEach((mesh, i) => {
      mesh.visible = i < Math.ceil(this.glowMeshes.length * hideFactor);
    });
    this.dustMeshes.forEach((mesh, i) => {
      mesh.visible = i < Math.ceil(this.dustMeshes.length * Math.max(hideFactor, 0.75));
    });
    const count = quality === 'low' ? Math.floor(this.fullBokehCount * 0.45) : quality === 'balanced' ? Math.floor(this.fullBokehCount * 0.72) : this.fullBokehCount;
    this.bokeh.count = count;
    this.bokehMaterial.uniforms.uOpacity.value = quality === 'low' ? 0.7 : 0.55;
  }

  update(time: number, pointer: Vector2, pixelRatio: number): void {
    for (const mesh of this.glowMeshes) {
      const material = mesh.material as ShaderMaterial;
      material.uniforms.uTime.value = time;
      material.uniforms.uRotation.value += 0.000018 * (1 + (mesh.position.z % 3));
    }
    for (const mesh of this.dustMeshes) {
      const material = mesh.material as ShaderMaterial;
      material.uniforms.uTime.value = time;
    }

    this.bokehMaterial.uniforms.uTime.value = time;
    this.bokehMaterial.uniforms.uMouse.value.set(pointer.x, pointer.y);
    this.bokehMaterial.uniforms.uPixelRatio.value = pixelRatio;
  }

  dispose(): void {
    for (const mesh of [...this.glowMeshes, ...this.dustMeshes]) {
      mesh.geometry.dispose();
      (mesh.material as ShaderMaterial).dispose();
    }
    this.bokeh.geometry.dispose();
    this.bokehMaterial.dispose();
  }
}
