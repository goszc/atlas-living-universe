import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  RingGeometry,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import {
  accretionFragmentShader,
  accretionVertexShader,
  bhParticleFragmentShader,
  bhParticleVertexShader,
  haloFragmentShader,
  jetParticleFragmentShader,
  jetParticleVertexShader,
  lensedArcFragmentShader,
  lensedArcVertexShader,
  haloVertexShader,
} from '../shaders/blackHole';
import { mulberry32, randomRange } from '../utils/math';

const HORIZON_RADIUS = 24;
const DISK_INNER = 26;
const DISK_OUTER = 178;
const PARTICLE_INNER = 32;
const PARTICLE_OUTER = 186;

export class BlackHole {
  readonly group = new Group();
  readonly horizonRadius = HORIZON_RADIUS;
  readonly pickRadius = 140;
  private readonly diskMaterials: ShaderMaterial[] = [];
  private readonly diskBaseOpacities: number[] = [];
  private readonly diskMeshes: Mesh[] = [];
  private readonly haloMaterial: ShaderMaterial;
  private readonly halo: Mesh;
  private readonly particleMaterial: ShaderMaterial;
  private readonly particles: Points;
  private readonly diskGroup = new Group();
  private readonly lensedArcMaterial: ShaderMaterial;
  private readonly lensedArc: Mesh;
  private readonly jetParticleMaterial: ShaderMaterial;
  private readonly jetParticles: Points;
  private readonly jetParticleCount = 1400;
  private readonly rng = mulberry32(0xbee0);
  private readonly fullParticleCount: number;

  constructor(scene: Scene, noise: import('three').Texture) {
    this.group.name = 'Vesper9';
    this.group.position.set(-620, 130, -1080);
    scene.add(this.group);

    this.group.add(this.diskGroup);
    this.diskGroup.rotation.z = 0.15;
    this.diskGroup.rotation.x = -0.03;

    const horizon = new Mesh(
      new SphereGeometry(HORIZON_RADIUS, 64, 48),
      new MeshBasicMaterial({ color: 0x000000, toneMapped: false }),
    );
    this.group.add(horizon);

    const layers = [
      { y: -3.2, scale: 1.035, opacity: 0.05 },
      { y: -1.5, scale: 1.016, opacity: 0.13 },
      { y: 0.0, scale: 1.0, opacity: 0.36 },
      { y: 1.6, scale: 0.987, opacity: 0.14 },
      { y: 3.3, scale: 0.96, opacity: 0.055 },
    ];

    for (let layer = 0; layer < layers.length; layer++) {
      const config = layers[layer];
      const material = new ShaderMaterial({
        name: `Atlas.AccretionDisc${layer}`,
        uniforms: {
          uNoise: { value: noise },
          uTime: { value: 0 },
          uOpacity: { value: config.opacity },
          uInner: { value: DISK_INNER },
          uOuter: { value: DISK_OUTER },
          uHot: { value: new Color('#ffe9c4') },
          uMid: { value: new Color('#ffb15a') },
          uOuterColor: { value: new Color('#ff4a1c') },
          uCenter: { value: new Vector3() },
          uPhase: { value: layer * 1.73 },
        },
        vertexShader: accretionVertexShader,
        fragmentShader: accretionFragmentShader,
        transparent: true,
        depthWrite: false,
        depthTest: true,
        blending: AdditiveBlending,
        side: DoubleSide,
      });
      const disk = new Mesh(
        new RingGeometry(DISK_INNER, DISK_OUTER, 768, 48),
        material,
      );
      disk.rotation.x = -Math.PI / 2;
      disk.position.y = config.y;
      disk.scale.setScalar(config.scale);
      disk.renderOrder = 5;
      this.diskGroup.add(disk);
      this.diskMeshes.push(disk);
      this.diskMaterials.push(material);
      this.diskBaseOpacities.push(config.opacity);
    }

    this.haloMaterial = new ShaderMaterial({
      name: 'Atlas.PhotonRing',
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 1.0 },
        uWhite: { value: new Color('#e9fcff') },
        uAmber: { value: new Color('#ffcb86') },
        uOuter: { value: new Color('#ff6438') },
      },
      vertexShader: haloVertexShader,
      fragmentShader: haloFragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: AdditiveBlending,
      side: DoubleSide,
    });
    this.halo = new Mesh(new PlaneGeometry(170, 170), this.haloMaterial);
    this.halo.frustumCulled = false;
    this.halo.renderOrder = 6;
    this.group.add(this.halo);

    this.lensedArcMaterial = new ShaderMaterial({
      name: 'Atlas.LensedDisc',
      uniforms: {
        uNoise: { value: noise },
        uTime: { value: 0 },
        uOpacity: { value: 0.5 },
        uWhite: { value: new Color('#fff0cf') },
        uAmber: { value: new Color('#ffb15e') },
        uOuter: { value: new Color('#ff5a35') },
      },
      vertexShader: lensedArcVertexShader,
      fragmentShader: lensedArcFragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: AdditiveBlending,
      side: DoubleSide,
    });
    this.lensedArc = new Mesh(new PlaneGeometry(220, 220), this.lensedArcMaterial);
    this.lensedArc.frustumCulled = false;
    this.lensedArc.renderOrder = 7;
    this.group.add(this.lensedArc);

    const jetPositions = new Float32Array(this.jetParticleCount * 3);
    const jetSides = new Float32Array(this.jetParticleCount);
    const jetSeeds = new Float32Array(this.jetParticleCount);
    const jetSpeeds = new Float32Array(this.jetParticleCount);
    const jetSizes = new Float32Array(this.jetParticleCount);
    for (let i = 0; i < this.jetParticleCount; i++) {
      jetSides[i] = this.rng() > 0.5 ? 1 : -1;
      jetSeeds[i] = this.rng();
      jetSpeeds[i] = this.rng();
      jetSizes[i] = randomRange(this.rng, 1.0, 3.4);
    }
    const jetParticleGeometry = new BufferGeometry();
    jetParticleGeometry.setAttribute('position', new BufferAttribute(jetPositions, 3));
    jetParticleGeometry.setAttribute('aSide', new BufferAttribute(jetSides, 1));
    jetParticleGeometry.setAttribute('aSeed', new BufferAttribute(jetSeeds, 1));
    jetParticleGeometry.setAttribute('aSpeed', new BufferAttribute(jetSpeeds, 1));
    jetParticleGeometry.setAttribute('aSize', new BufferAttribute(jetSizes, 1));

    this.jetParticleMaterial = new ShaderMaterial({
      name: 'Atlas.JetParticles',
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: 1 },
      },
      vertexShader: jetParticleVertexShader,
      fragmentShader: jetParticleFragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: AdditiveBlending,
    });
    this.jetParticles = new Points(jetParticleGeometry, this.jetParticleMaterial);
    this.jetParticles.frustumCulled = false;
    this.jetParticles.renderOrder = 7;
    this.diskGroup.add(this.jetParticles);

    this.fullParticleCount = 2200;
    const count = this.fullParticleCount;
    const positions = new Float32Array(count * 3);
    const angles = new Float32Array(count);
    const radii = new Float32Array(count);
    const speeds = new Float32Array(count);
    const seeds = new Float32Array(count);
    const sizes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const radius = randomRange(this.rng, PARTICLE_INNER, PARTICLE_OUTER);
      const angle = this.rng() * Math.PI * 2;
      angles[i] = angle;
      radii[i] = radius;
      speeds[i] = (0.05 + this.rng() * 0.13) * (110 / radius);
      seeds[i] = this.rng();
      sizes[i] = randomRange(this.rng, 1.1, 3.3) * (radius < 90 ? 1.25 : 0.9);
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = 0;
      positions[i * 3 + 2] = Math.sin(angle) * radius;
    }

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('aAngle', new BufferAttribute(angles, 1));
    geometry.setAttribute('aRadius', new BufferAttribute(radii, 1));
    geometry.setAttribute('aSpeed', new BufferAttribute(speeds, 1));
    geometry.setAttribute('aSeed', new BufferAttribute(seeds, 1));
    geometry.setAttribute('aSize', new BufferAttribute(sizes, 1));

    this.particleMaterial = new ShaderMaterial({
      name: 'Atlas.AccretionParticles',
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: 1 },
      },
      vertexShader: bhParticleVertexShader,
      fragmentShader: bhParticleFragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: AdditiveBlending,
    });

    this.particles = new Points(geometry, this.particleMaterial);
    this.particles.frustumCulled = false;
    this.particles.renderOrder = 5;
    this.diskGroup.add(this.particles);
  }

  update(time: number, camera: PerspectiveCamera, pixelRatio: number): void {
    for (const material of this.diskMaterials) {
      material.uniforms.uTime.value = time;
    }
    this.particleMaterial.uniforms.uTime.value = time;
    this.particleMaterial.uniforms.uPixelRatio.value = pixelRatio;
    this.haloMaterial.uniforms.uTime.value = time;
    this.halo.quaternion.copy(camera.quaternion);
    this.lensedArcMaterial.uniforms.uTime.value = time;
    this.lensedArc.quaternion.copy(camera.quaternion);
    this.jetParticleMaterial.uniforms.uTime.value = time;
    this.jetParticleMaterial.uniforms.uPixelRatio.value = pixelRatio;
    this.diskGroup.rotation.y = time * 0.003;
  }

  setPulse(amount: number): void {
    const intensity = 1 + amount * 0.65;
    this.haloMaterial.uniforms.uOpacity.value = intensity;
    this.lensedArcMaterial.uniforms.uOpacity.value = 0.85 * intensity;
    for (let i = 0; i < this.diskMaterials.length; i++) {
      this.diskMaterials[i].uniforms.uOpacity.value = this.diskBaseOpacities[i] * intensity;
    }
  }

  setQuality(quality: 'high' | 'balanced' | 'low'): void {
    const count = quality === 'low' ? 650 : quality === 'balanced' ? 1400 : this.fullParticleCount;
    this.particles.geometry.setDrawRange(0, count);
    this.jetParticles.geometry.setDrawRange(0, quality === 'low' ? 360 : quality === 'balanced' ? 650 : this.jetParticleCount);
    this.halo.visible = true;
    this.diskMeshes.forEach((mesh, index) => {
      mesh.visible = quality === 'high' || (quality === 'balanced' && index >= 1 && index <= 3) || (quality === 'low' && index === 2);
    });
  }

  getWorldPosition(target: Vector3): Vector3 {
    return target.copy(this.group.position);
  }

  dispose(): void {
    this.group.traverse((child) => {
      const mesh = child as Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const material = mesh.material as ShaderMaterial | ShaderMaterial[] | undefined;
      if (Array.isArray(material)) material.forEach((m) => m.dispose());
      else if (material) material.dispose();
    });
  }
}
