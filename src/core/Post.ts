import {
  PerspectiveCamera,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { finishFragmentShader, fullscreenVertexShader, lensFragmentShader } from '../shaders/post';
import { blackHoleShadowFragmentShader } from '../shaders/blackHole';

/**
 * HDR pipeline:
 *   scene → gravitational lens → bloom → tone map → FXAA → film finish
 */
export class Post {
  readonly composer: EffectComposer;
  private readonly renderer: WebGLRenderer;
  private readonly bloom: UnrealBloomPass;
  private readonly lens: ShaderPass;
  private readonly blackHoleShadow: ShaderPass;
  private readonly finish: ShaderPass;
  private readonly fxaa: ShaderPass;
  private width = 1;
  private height = 1;
  private pixelRatio = 1;
  private readonly scratch = new Vector3();
  private readonly scratchTop = new Vector3();
  private readonly cameraUp = new Vector3();
  private readonly cameraForward = new Vector3();
  private baseBloom = 1.02;
  private lensEnabled = true;

  constructor(renderer: WebGLRenderer, scene: import('three').Scene, camera: PerspectiveCamera) {
    this.renderer = renderer;
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.pixelRatio = renderer.getPixelRatio();

    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));

    this.lens = new ShaderPass({
      name: 'Atlas.GravitationalLens',
      uniforms: {
        tDiffuse: { value: null },
        uCenter: { value: new Vector2(0.5, 0.5) },
        uRadius: { value: 0.05 },
        uAspect: { value: this.width / this.height },
        uStrength: { value: 1.0 },
        uSpin: { value: 0.5 },
        uTime: { value: 0 },
        uActive: { value: 0 },
      },
      vertexShader: fullscreenVertexShader,
      fragmentShader: lensFragmentShader,
    });
    this.composer.addPass(this.lens);

    this.bloom = new UnrealBloomPass(
      new Vector2(this.width, this.height),
      0.52,
      0.18,
      1.1,
    );
    this.composer.addPass(this.bloom);

    this.blackHoleShadow = new ShaderPass({
      name: 'Atlas.BlackHoleShadow',
      uniforms: {
        tDiffuse: { value: null },
        uCenter: { value: new Vector2(0.5, 0.5) },
        uRadius: { value: 0.04 },
        uAspect: { value: this.width / this.height },
        uActive: { value: 0 },
        uMask: { value: 1 },
      },
      vertexShader: fullscreenVertexShader,
      fragmentShader: blackHoleShadowFragmentShader,
    });
    this.composer.addPass(this.blackHoleShadow);

    this.composer.addPass(new OutputPass());

    this.fxaa = new ShaderPass(FXAAShader);
    this.fxaa.material.uniforms['resolution'].value.set(1 / (this.width * this.pixelRatio), 1 / (this.height * this.pixelRatio));
    this.composer.addPass(this.fxaa);

    this.finish = new ShaderPass({
      name: 'Atlas.FilmFinish',
      uniforms: {
        tDiffuse: { value: null },
        uTime: { value: 0 },
        uResolution: { value: new Vector2(this.width * this.pixelRatio, this.height * this.pixelRatio) },
        uVignette: { value: 0.52 },
        uGrain: { value: 0.012 },
      },
      vertexShader: fullscreenVertexShader,
      fragmentShader: finishFragmentShader,
    });
    this.composer.addPass(this.finish);
  }

  setSize(width: number, height: number, pixelRatio: number): void {
    this.width = width;
    this.height = height;
    this.pixelRatio = pixelRatio;
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
    this.lens.uniforms.uAspect.value = width / Math.max(height, 1);
    this.blackHoleShadow.uniforms.uAspect.value = width / Math.max(height, 1);
    this.fxaa.material.uniforms['resolution'].value.set(1 / (width * pixelRatio), 1 / (height * pixelRatio));
    this.finish.uniforms.uResolution.value.set(width * pixelRatio, height * pixelRatio);
    this.bloom.setSize(width * pixelRatio, height * pixelRatio);
  }

  setQuality(tier: 'high' | 'balanced' | 'low'): void {
    this.baseBloom = tier === 'high' ? 0.52 : tier === 'balanced' ? 0.48 : 0.42;
    this.bloom.strength = this.baseBloom;
    this.fxaa.enabled = tier !== 'low';
  }

  setLensEnabled(value: boolean): void {
    this.lensEnabled = value;
    if (!value) {
      this.lens.uniforms.uActive.value = 0;
      this.blackHoleShadow.uniforms.uActive.value = 0;
    }
  }

  setSequence(amount: number): void {
    this.renderer.toneMappingExposure = 0.92 + amount * 0.08;
    this.bloom.strength = this.baseBloom + amount * 0.18;
  }

  updateLens(
    bhPosition: Vector3,
    camera: PerspectiveCamera,
    horizonRadius: number,
    time: number,
    boost: number,
  ): void {
    camera.updateMatrixWorld();
    if (!this.lensEnabled) {
      this.lens.uniforms.uActive.value = 0;
      this.blackHoleShadow.uniforms.uActive.value = 0;
      return;
    }
    this.cameraForward.set(0, 0, -1).applyQuaternion(camera.quaternion);
    const toHole = this.scratch.copy(bhPosition).sub(camera.position);
    const inFront = toHole.dot(this.cameraForward) > 1;
    this.lens.uniforms.uTime.value = time;

    if (!inFront) {
      this.lens.uniforms.uActive.value = 0;
      this.blackHoleShadow.uniforms.uActive.value = 0;
      return;
    }

    const projected = this.scratch.copy(bhPosition).project(camera);
    const centerX = projected.x * 0.5 + 0.5;
    const centerY = projected.y * 0.5 + 0.5;

    if (projected.z > 1 || centerX < -0.4 || centerX > 1.4 || centerY < -0.4 || centerY > 1.4) {
      this.lens.uniforms.uActive.value = 0;
      this.blackHoleShadow.uniforms.uActive.value = 0;
      return;
    }

    this.cameraUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
    this.scratchTop.copy(bhPosition).addScaledVector(this.cameraUp, horizonRadius * 0.96).project(camera);
    const topX = this.scratchTop.x * 0.5 + 0.5;
    const topY = this.scratchTop.y * 0.5 + 0.5;
    const uvRadius = Math.hypot(topX - centerX, topY - centerY);

    this.lens.uniforms.uActive.value = 1;
    this.lens.uniforms.uCenter.value.set(centerX, centerY);
    this.blackHoleShadow.uniforms.uActive.value = 1;
    this.blackHoleShadow.uniforms.uCenter.value.set(centerX, centerY);
    this.blackHoleShadow.uniforms.uRadius.value = Math.max(0.0008, uvRadius);
    this.blackHoleShadow.uniforms.uMask.value = uvRadius < 0.55 ? 1 : 0;
    this.lens.uniforms.uAspect.value = this.width / Math.max(this.height, 1);
    this.lens.uniforms.uRadius.value = Math.min(0.28, Math.max(0.0006, uvRadius));
    this.lens.uniforms.uStrength.value = uvRadius < 0.18 ? boost * 1.9 : 0;
    this.lens.uniforms.uSpin.value = 0.55 + boost * 0.8;
    this.lens.uniforms.uTime.value = time;
  }

  render(time: number): void {
    this.finish.uniforms.uTime.value = time;
    this.composer.render();
  }

  dispose(): void {
    this.composer.dispose();
  }
}
