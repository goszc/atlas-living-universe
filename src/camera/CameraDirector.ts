import {
  CatmullRomCurve3,
  Euler,
  Matrix4,
  PerspectiveCamera,
  Quaternion,
  Vector2,
  Vector3,
} from 'three';
import type { CelestialBody } from '../types';
import { PILLARS_SECTION_POSITION, PILLARS_SECTION_TARGET } from '../data/regions';
import { clamp, damp, lerp, smoothstep, smootherstep } from '../utils/math';

const SECTION_COUNT = 8;
const WORLD_UP = new Vector3(0, 1, 0);

const FOVS = [48, 54, 52, 52, 48, 44, 46, 52];
const FOCUS_FOV: Record<string, number> = {
  star: 54,
  nyx: 40,
  thalassa: 40,
  aurelia: 42,
  vesper: 48,
};

export class CameraDirector {
  readonly camera: PerspectiveCamera;
  journey = 0;
  journeyTarget = 0;
  autopilot = false;

  private readonly worldBodies: Map<string, CelestialBody>;
  private readonly basePositions: Vector3[] = [];
  private readonly baseTargets: Vector3[] = [];
  private readonly posCurve: CatmullRomCurve3;
  private readonly targetCurve: CatmullRomCurve3;

  private focusBodyInternal: CelestialBody | null = null;
  private focusActive = false;
  private focusMix = 0;
  private focusTheta = 0;
  private focusPhi = 0;
  private focusYaw = 0;
  private focusYawTarget = 0;
  private focusPitch = 0;
  private focusPitchTarget = 0;
  private focusZoom = 1;
  private focusZoomTarget = 1;
  private focusDistance = 100;

  private exploreYaw = 0;
  private exploreYawTarget = 0;
  private explorePitch = 0;
  private explorePitchTarget = 0;
  private lastDragTime = -10;

  private pointer = new Vector2();
  private pointerSmooth = new Vector2();
  private dragging = false;
  private sequence = 0;
  private descent = 0;

  private freeActive = false;
  private freeBlend = 0;
  private freeSpeed = 120;
  private freeYaw = 0;
  private freePitch = 0;
  private freeAxes = { forward: 0, right: 0, up: 0, boost: false };
  private readonly freePosition = new Vector3();
  private readonly freeQuaternion = new Quaternion();
  private readonly freeEuler = new Euler(0, 0, 0, 'YXZ');
  private readonly freeVelocity = new Vector3();
  private readonly freeForward = new Vector3();
  private readonly freeRight = new Vector3();
  private readonly freeUp = new Vector3();
  private readonly freeDesired = new Vector3();

  private entered = false;
  private introProgress = 0;
  private introFromPosition = new Vector3();
  private introFromTarget = new Vector3();
  private introFromQuat = new Quaternion();
  private introFromFov = 48;

  private fov = 48;
  private lastFov = 0;

  private readonly journeyPosition = new Vector3();
  private readonly journeyTargetPos = new Vector3();
  private readonly focusPosition = new Vector3();
  private readonly focusTargetPos = new Vector3();
  private readonly focusDesiredPos = new Vector3();
  private readonly focusDesiredTarget = new Vector3();
  private focusNeedsInit = true;
  private readonly finalPosition = new Vector3();
  private readonly finalTarget = new Vector3();
  private readonly finalQuat = new Quaternion();
  private readonly journeyQuat = new Quaternion();
  private readonly focusQuat = new Quaternion();
  private readonly lookMatrix = new Matrix4();
  private readonly scratchA = new Vector3();
  private readonly scratchB = new Vector3();
  private readonly scratchC = new Vector3();
  private readonly scratchD = new Vector3();
  private readonly starPosition = new Vector3();
  private readonly offsetScratch = new Vector3();

  constructor(camera: PerspectiveCamera, bodies: CelestialBody[]) {
    this.camera = camera;
    this.worldBodies = new Map(bodies.map((b) => [b.meta.id, b]));

    for (let i = 0; i < SECTION_COUNT; i++) {
      this.basePositions.push(new Vector3());
      this.baseTargets.push(new Vector3());
    }
    this.posCurve = new CatmullRomCurve3(this.basePositions, false, 'catmullrom', 0.42);
    this.targetCurve = new CatmullRomCurve3(this.baseTargets, false, 'catmullrom', 0.42);

    this.updateKeyframes();
    this.camera.fov = 46;
    this.camera.position.set(250, 340, 1200);
    this.camera.lookAt(0, 20, -100);
    this.camera.updateProjectionMatrix();
  }

  get isFocused(): boolean {
    return this.focusActive;
  }

  get isFree(): boolean {
    return this.freeActive;
  }

  get freeFlightSpeed(): number {
    return this.freeSpeed;
  }

  get focusedBody(): CelestialBody | null {
    return this.focusBodyInternal;
  }

  get activeSection(): number {
    return Math.round(this.journey);
  }

  get targetSection(): number {
    return Math.round(this.journeyTarget);
  }

  get hasEntered(): boolean {
    return this.entered;
  }

  get introDone(): boolean {
    return this.introProgress >= 1;
  }

  finishIntro(): void {
    this.introProgress = 1;
  }

  enter(): void {
    if (this.entered) return;
    this.entered = true;
    this.introFromPosition.copy(this.camera.position);
    this.directionToTarget(this.camera.quaternion, this.introFromTarget);
    this.introFromQuat.copy(this.camera.quaternion);
    this.introFromFov = this.camera.fov;
    this.introProgress = 0;
  }

  setPointer(x: number, y: number): void {
    this.pointer.set(x, y);
  }

  beginDrag(): void {
    if (!this.entered) return;
    this.dragging = true;
    this.autopilot = false;
  }

  endDrag(): void {
    this.dragging = false;
    this.lastDragTime = performance.now() / 1000;
  }

  orbit(dx: number, dy: number): void {
    if (!this.entered) return;
    if (this.freeActive) {
      this.freeYaw -= dx * 0.003;
      this.freePitch = clamp(this.freePitch - dy * 0.0026, -1.45, 1.45);
      return;
    }
    this.autopilot = false;
    if (this.focusActive) {
      this.focusYawTarget = clamp(this.focusYawTarget - dx * 0.0042, -2.2, 2.2);
      this.focusPitchTarget = clamp(this.focusPitchTarget + dy * 0.0032, -0.52, 0.62);
    } else {
      this.exploreYawTarget = clamp(this.exploreYawTarget - dx * 0.0015, -0.34, 0.34);
      this.explorePitchTarget = clamp(this.explorePitchTarget + dy * 0.0011, -0.16, 0.18);
    }
  }

  scroll(delta: number): void {
    if (!this.entered) return;
    if (this.freeActive) {
      this.freeSpeed = clamp(this.freeSpeed * (1 - delta * 0.0008), 35, 620);
      return;
    }
    this.autopilot = false;
    if (this.focusActive) {
      this.focusZoomTarget = clamp(this.focusZoomTarget + delta * 0.0007, 0.68, 1.75);
      return;
    }
    this.journeyTarget = clamp(this.journeyTarget + delta * 0.0011, 0, SECTION_COUNT - 1);
  }

  goToSection(index: number): void {
    if (!this.entered) return;
    this.freeActive = false;
    this.unfocus();
    this.journeyTarget = clamp(index, 0, SECTION_COUNT - 1);
    this.autopilot = false;
  }

  enterFreeFlight(): void {
    if (!this.entered || this.freeActive) return;
    this.freeActive = true;
    this.autopilot = false;
    this.focusActive = false;
    this.focusBodyInternal = null;
    this.focusMix = 0;
    this.sequence = 0;
    this.exploreYawTarget = 0;
    this.explorePitchTarget = 0;
    this.introProgress = 1;
    this.freeBlend = 1;
    this.freePosition.copy(this.camera.position);
    this.freeEuler.setFromQuaternion(this.camera.quaternion, 'YXZ');
    this.freeYaw = this.freeEuler.y;
    this.freePitch = this.freeEuler.x;
    this.freeQuaternion.copy(this.camera.quaternion);
    this.freeVelocity.set(0, 0, 0);
    this.freeAxes = { forward: 0, right: 0, up: 0, boost: false };
  }

  exitFreeFlight(): void {
    this.freeActive = false;
  }

  setFreeAxes(axes: { forward: number; right: number; up: number; boost: boolean }): void {
    this.freeAxes.forward = axes.forward;
    this.freeAxes.right = axes.right;
    this.freeAxes.up = axes.up;
    this.freeAxes.boost = axes.boost;
  }

  focus(body: CelestialBody): void {
    if (!this.entered) return;
    this.freeActive = false;
    this.autopilot = false;

    const bodyPos = body.getPosition(this.scratchA);
    if (body.meta.id === 'star') {
      this.focusTheta = 0.08;
      this.focusPhi = 1.35;
    } else if (body.meta.id === 'vesper') {
      this.focusTheta = 0.52;
      this.focusPhi = 1.25;
    } else {
      const starAz = Math.atan2(-bodyPos.z, -bodyPos.x);
      const theta = starAz + body.focusLightAngle;
      this.focusPhi = Math.PI / 2 - body.focusElevation;
      this.focusTheta = theta;
      this.focusTheta = Math.atan2(Math.sin(this.focusTheta), Math.cos(this.focusTheta));
    }

    this.focusYaw = 0;
    this.focusYawTarget = 0;
    this.focusPitch = 0;
    this.focusPitchTarget = 0;
    this.focusZoom = 1;
    this.focusZoomTarget = 1;
    this.focusDistance = body.focusDistance;
    if (this.focusMix < 0.05) this.focusNeedsInit = true;
    this.focusBodyInternal = body;
    this.focusActive = true;
    this.exploreYawTarget = 0;
    this.explorePitchTarget = 0;
  }

  unfocus(): void {
    this.focusActive = false;
    this.sequence = 0;
  }

  clearFocus(): void {
    this.focusActive = false;
    this.focusBodyInternal = null;
    this.focusMix = 0;
    this.sequence = 0;
  }

  setAutopilot(on: boolean): void {
    if (!this.entered) return;
    this.freeActive = false;
    this.autopilot = on;
    if (on) {
      this.unfocus();
      if (this.journeyTarget >= SECTION_COUNT - 1.2) {
        this.journeyTarget = 0;
        this.journey = 0;
      }
    }
  }

  toggleAutopilot(): boolean {
    this.setAutopilot(!this.autopilot);
    return this.autopilot;
  }

  home(): void {
    this.freeActive = false;
    this.clearFocus();
    this.autopilot = false;
    this.journey = 0;
    this.journeyTarget = 0;
    this.exploreYaw = 0;
    this.exploreYawTarget = 0;
    this.explorePitch = 0;
    this.explorePitchTarget = 0;
    this.focusZoom = 1;
    this.focusZoomTarget = 1;
    this.sequence = 0;
  }

  setSequence(amount: number): void {
    this.sequence = clamp(amount, 0, 1);
  }

  startDescent(): void {
    this.descent = 0;
  }

  setDescent(amount: number): void {
    this.descent = clamp(amount, 0, 1);
  }

  clearDescent(): void {
    this.descent = 0;
  }

  get isDescending(): boolean {
    return this.descent > 0.001;
  }

  update(dt: number, time: number): void {
    const safeDt = Math.min(dt, 0.05);
    this.pointerSmooth.x = damp(this.pointerSmooth.x, this.pointer.x, 3.2, safeDt);
    this.pointerSmooth.y = damp(this.pointerSmooth.y, this.pointer.y, 3.2, safeDt);

    this.focusYaw = damp(this.focusYaw, this.focusYawTarget, 4.5, safeDt);
    this.focusPitch = damp(this.focusPitch, this.focusPitchTarget, 4.5, safeDt);
    this.focusZoom = damp(this.focusZoom, this.focusZoomTarget, 3.0, safeDt);

    const now = performance.now() / 1000;
    if (!this.dragging && now - this.lastDragTime > 2.4) {
      this.exploreYawTarget = damp(this.exploreYawTarget, 0, 0.7, safeDt);
      this.explorePitchTarget = damp(this.explorePitchTarget, 0, 0.7, safeDt);
    }
    this.exploreYaw = damp(this.exploreYaw, this.exploreYawTarget, 2.2, safeDt);
    this.explorePitch = damp(this.explorePitch, this.explorePitchTarget, 2.2, safeDt);

    if (!this.entered) {
      this.updateIntroIdle(time);
      return;
    }

    if (this.freeActive) this.updateFreeFlight(safeDt);

    if (this.autopilot && !this.focusActive && !this.freeActive) {
      this.journeyTarget = clamp(this.journeyTarget + safeDt * 0.055, 0, SECTION_COUNT - 1);
      if (this.journeyTarget >= SECTION_COUNT - 1) {
        this.autopilot = false;
      }
    }

    this.journey = damp(this.journey, this.journeyTarget, 2.1, safeDt);
    if (Math.abs(this.journey - this.journeyTarget) < 0.0003) this.journey = this.journeyTarget;

    this.focusMix = damp(this.focusMix, this.focusActive ? 1 : 0, 1.85, safeDt);
    if (this.focusMix < 0.002 && !this.focusActive) {
      this.focusBodyInternal = null;
    }

    if (this.introProgress < 1) {
      this.introProgress = Math.min(1, this.introProgress + safeDt / 4.8);
    }

    this.updateKeyframes();
    this.composePoses(time, safeDt);

    let mix = smootherstep(0, 1, this.focusMix);
    if (!this.focusBodyInternal) mix = 0;

    this.finalPosition.copy(this.journeyPosition);
    this.finalTarget.copy(this.journeyTargetPos);
    this.finalQuat.copy(this.journeyQuat);
    let targetFov = this.getJourneyFov();

    if (this.focusBodyInternal && mix > 0) {
      this.finalPosition.lerp(this.focusPosition, mix);
      this.finalTarget.lerp(this.focusTargetPos, mix);
      this.finalQuat.slerpQuaternions(this.journeyQuat, this.focusQuat, mix);
      targetFov = lerp(targetFov, this.getFocusFov(), mix);
    }

    if (this.sequence > 0.001) {
      const shake = this.sequence * 0.5;
      this.finalPosition.x += Math.sin(time * 37.0) * shake;
      this.finalPosition.y += Math.sin(time * 29.0 + 1.7) * shake * 0.6;
      targetFov += this.sequence * 2.2;
    }

    if (this.introProgress < 1) {
      const introEase = smootherstep(0, 1, this.introProgress);
      this.finalPosition.lerpVectors(this.introFromPosition, this.finalPosition, introEase);
      this.finalTarget.lerpVectors(this.introFromTarget, this.finalTarget, introEase);
      this.finalQuat.slerpQuaternions(this.introFromQuat, this.finalQuat, introEase);
      targetFov = lerp(this.introFromFov, targetFov, introEase);
    }

    if (this.freeActive) {
      this.freeBlend = damp(this.freeBlend, 1, 10, safeDt);
    } else if (this.freeBlend > 0.0005) {
      this.freeBlend = damp(this.freeBlend, 0, 2.1, safeDt);
    } else {
      this.freeBlend = 0;
    }

    if (this.freeBlend > 0.0005) {
      this.finalPosition.lerp(this.freePosition, this.freeBlend);
      this.finalQuat.slerp(this.freeQuaternion, this.freeBlend);
      targetFov = lerp(targetFov, 55, this.freeBlend);
    }

    if (this.descent > 0.001 && this.focusBodyInternal?.meta.id === 'vesper') {
      const bhPos = this.focusBodyInternal.getPosition(this.scratchA);
      const theta = this.focusTheta + this.focusYaw;
      const phi = clamp(this.focusPhi + this.focusPitch, 0.16, Math.PI - 0.16);
      const dir = this.scratchB.set(Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta));
      const eased = smootherstep(0, 1, this.descent);
      const distance = lerp(this.focusDistance, 40, eased);
      this.finalPosition.copy(bhPos).addScaledVector(dir, distance);
      this.finalTarget.copy(bhPos);
      this.lookAtQuaternion(this.finalPosition, this.finalTarget, this.finalQuat);
      targetFov = lerp(this.getFocusFov(), 82, eased);
    }

    this.applyCamera(this.finalPosition, this.finalTarget, targetFov, safeDt, this.finalQuat);
  }

  private updateFreeFlight(dt: number): void {
    const cp = Math.cos(this.freePitch);
    this.freeForward.set(-Math.sin(this.freeYaw) * cp, Math.sin(this.freePitch), -Math.cos(this.freeYaw) * cp);
    this.freeRight.set(Math.cos(this.freeYaw), 0, -Math.sin(this.freeYaw));
    this.freeUp.crossVectors(this.freeRight, this.freeForward).normalize();

    this.freeDesired.set(0, 0, 0);
    this.freeDesired.addScaledVector(this.freeForward, this.freeAxes.forward);
    this.freeDesired.addScaledVector(this.freeRight, this.freeAxes.right);
    this.freeDesired.addScaledVector(this.freeUp, this.freeAxes.up);
    if (this.freeDesired.lengthSq() > 1) this.freeDesired.normalize();
    this.freeDesired.multiplyScalar(this.freeSpeed * (this.freeAxes.boost ? 4.5 : 1));

    this.freeVelocity.lerp(this.freeDesired, 1 - Math.exp(-5.5 * dt));
    this.freePosition.addScaledVector(this.freeVelocity, dt);

    const radius = this.freePosition.length();
    if (radius > 9000) this.freePosition.multiplyScalar(9000 / radius);
    if (radius < 55) this.freePosition.multiplyScalar(55 / Math.max(radius, 0.0001));

    this.freeEuler.set(this.freePitch, this.freeYaw, 0, 'YXZ');
    this.freeQuaternion.setFromEuler(this.freeEuler);
  }

  private updateIntroIdle(time: number): void {
    const drift = Math.sin(time * 0.026);
    this.scratchA.set(205 + drift * 26, 298 + Math.sin(time * 0.045) * 12, 900 + Math.cos(time * 0.02) * 18);
    this.scratchB.set(-385, 82, -140);

    this.scratchA.x += this.pointerSmooth.x * 16;
    this.scratchA.y += this.pointerSmooth.y * 10;
    this.scratchB.x += this.pointerSmooth.x * 30;
    this.scratchB.y += this.pointerSmooth.y * 18;

    this.lookAtQuaternion(this.scratchA, this.scratchB, this.finalQuat);
    this.applyCamera(this.scratchA, this.scratchB, this.camera.aspect < 0.82 ? 53 : 46, 0.016, this.finalQuat);
  }

  private updateKeyframes(): void {
    const star = this.getPosition('star', this.starPosition);
    const nyx = this.getPosition('nyx', this.scratchB);
    const thalassa = this.getPosition('thalassa', this.scratchC);
    const aurelia = this.getPosition('aurelia', this.scratchD);

    // 0 — Origin
    this.basePositions[0].set(138, 158, 540);
    this.baseTargets[0].set(0, 12, -80);

    // 1 — The star
    this.basePositions[1].set(18, 52, 238);
    this.baseTargets[1].set(0, 8, 0);

    // 2 — The nebula
    this.basePositions[2].set(-160, 250, -620);
    this.baseTargets[2].set(-600, 195, -1900);

    // 3 ? The Pillars
    this.basePositions[3].set(PILLARS_SECTION_POSITION.x, PILLARS_SECTION_POSITION.y, PILLARS_SECTION_POSITION.z);
    this.baseTargets[3].set(PILLARS_SECTION_TARGET.x, PILLARS_SECTION_TARGET.y, PILLARS_SECTION_TARGET.z);

    // 4 ? The worlds (live centre of the three planets)
    const center = this.baseTargets[4]
      .copy(nyx)
      .add(thalassa)
      .add(aurelia)
      .multiplyScalar(1 / 3);
    this.baseTargets[4].add(this.offsetScratch.set(0, 8, 0));
    this.basePositions[4].copy(center).add(this.offsetScratch.set(385, 205, 600));

    // 4 — Aurelia's rings, composed relative to the star and its equator
    const toStar = this.scratchA.copy(star).sub(aurelia).normalize();
    const starAz = Math.atan2(toStar.z, toStar.x);
    const ringAz = starAz + 0.88;
    const ringPhi = Math.PI / 2 - 0.4;
    const ringDir = new Vector3(
      Math.sin(ringPhi) * Math.cos(ringAz),
      Math.cos(ringPhi),
      Math.sin(ringPhi) * Math.sin(ringAz),
    );
    this.baseTargets[5].copy(aurelia);
    this.basePositions[5].copy(aurelia).addScaledVector(ringDir, 305);

    // 5 — The abyss
    const vesper = this.getPosition('vesper', this.scratchA);
    this.baseTargets[6].copy(vesper).add(new Vector3(0, 4, 0));
    this.basePositions[6].copy(vesper).add(new Vector3(210, 112, 332));

    // 6 — Epilogue
    this.basePositions[7].set(20, 820, 1760);
    this.baseTargets[7].set(-100, 30, -250);

  }

  private composePoses(time: number, dt: number): void {
    const t = clamp(this.journey / (SECTION_COUNT - 1), 0, 1);
    this.posCurve.getPoint(t, this.journeyPosition);
    this.targetCurve.getPoint(t, this.journeyTargetPos);

    // Subtle life, even when the camera is at rest.
    const driftX = Math.sin(time * 0.052) * 3.6;
    const driftY = Math.cos(time * 0.041) * 2.7;
    this.journeyTargetPos.x += driftX;
    this.journeyTargetPos.y += driftY;

    if (Math.abs(this.exploreYaw) > 0.0001 || Math.abs(this.explorePitch) > 0.0001) {
      const offset = this.scratchA.copy(this.journeyPosition).sub(this.journeyTargetPos);
      const forward = this.scratchB.copy(this.journeyTargetPos).sub(this.journeyPosition).normalize();
      const right = this.scratchC.crossVectors(forward, WORLD_UP).normalize();
      offset.applyAxisAngle(WORLD_UP, this.exploreYaw);
      offset.applyAxisAngle(right, this.explorePitch);
      this.journeyPosition.copy(this.journeyTargetPos).add(offset);
    }

    // Mouse parallax, expressed in the current frame's basis.
    const forward = this.scratchB.copy(this.journeyTargetPos).sub(this.journeyPosition).normalize();
    const right = this.scratchC.crossVectors(forward, WORLD_UP).normalize();
    const up = this.scratchD.crossVectors(right, forward).normalize();
    this.journeyPosition.addScaledVector(right, this.pointerSmooth.x * 9.5);
    this.journeyPosition.addScaledVector(up, this.pointerSmooth.y * 6.2);
    this.journeyTargetPos.addScaledVector(right, this.pointerSmooth.x * 19);
    this.journeyTargetPos.addScaledVector(up, this.pointerSmooth.y * 11);

    this.lookAtQuaternion(this.journeyPosition, this.journeyTargetPos, this.journeyQuat);

    if (!this.focusBodyInternal) return;

    const bodyPos = this.focusBodyInternal.getPosition(this.scratchA);
    const theta = this.focusTheta + this.focusYaw + Math.sin(time * 0.042) * 0.025;
    const phi = clamp(this.focusPhi + this.focusPitch + Math.sin(time * 0.031) * 0.01, 0.16, Math.PI - 0.16);
    const sinPhi = Math.sin(phi);
    this.scratchB.set(sinPhi * Math.cos(theta), Math.cos(phi), sinPhi * Math.sin(theta));

    const zoom = this.focusZoom * (1 - this.sequence * 0.15);
    const portraitDistance = this.camera.aspect < 0.82 ? 1.38 : 1;
    const distance = this.focusDistance * zoom * portraitDistance;
    this.focusDesiredPos.copy(bodyPos).addScaledVector(this.scratchB, distance);

    const fwd = this.scratchD.copy(bodyPos).sub(this.focusDesiredPos).normalize();
    const rightF = this.scratchC.crossVectors(fwd, WORLD_UP).normalize();
    const upF = this.scratchD.crossVectors(rightF, fwd).normalize();
    this.focusDesiredPos.addScaledVector(rightF, this.pointerSmooth.x * distance * 0.006);
    this.focusDesiredPos.addScaledVector(upF, this.pointerSmooth.y * distance * 0.006);
    this.focusDesiredTarget.copy(bodyPos);

    if (this.focusNeedsInit) {
      this.focusPosition.copy(this.camera.position);
      this.directionToTarget(this.camera.quaternion, this.focusTargetPos);
      this.focusNeedsInit = false;
    }

    const focusAlpha = 1 - Math.exp(-4.2 * dt);
    this.focusPosition.lerp(this.focusDesiredPos, focusAlpha);
    this.focusTargetPos.lerp(this.focusDesiredTarget, focusAlpha);

    this.lookAtQuaternion(this.focusPosition, this.focusTargetPos, this.focusQuat);

    // A whisper of roll during the gravitational sequence.
    if (this.sequence > 0.001) {
      this.scratchB.copy(this.focusTargetPos).sub(this.focusPosition).normalize();
      const roll = new Quaternion().setFromAxisAngle(this.scratchB, Math.sin(time * 0.7) * 0.006 * this.sequence);
      this.focusQuat.multiply(roll);
    }
  }

  private getFocusFov(): number {
    if (!this.focusBodyInternal) return 46;
    const base = FOCUS_FOV[this.focusBodyInternal.meta.id] ?? 44;
    return this.camera.aspect < 0.82 ? base * 1.04 : base;
  }

  private getJourneyFov(): number {
    const t = clamp(this.journey / (SECTION_COUNT - 1), 0, 1) * (SECTION_COUNT - 1);
    const i = Math.min(SECTION_COUNT - 2, Math.floor(t));
    const f = smoothstep(0, 1, t - i);
    const base = lerp(FOVS[i], FOVS[i + 1], f);
    return this.camera.aspect < 0.82 ? base * 1.2 : base;
  }

  private applyCamera(position: Vector3, target: Vector3, fov: number, dt: number, quaternion?: Quaternion): void {
    this.camera.position.copy(position);
    if (quaternion) {
      this.camera.quaternion.copy(quaternion);
    } else {
      this.lookAtQuaternion(position, target, this.finalQuat);
      this.camera.quaternion.copy(this.finalQuat);
    }
    this.fov = damp(this.fov, fov, 4.2, dt);
    this.camera.fov = this.fov;
    if (Math.abs(this.fov - this.lastFov) > 0.0005) {
      this.camera.updateProjectionMatrix();
      this.lastFov = this.fov;
    }
    this.camera.updateMatrixWorld();
  }

  private lookAtQuaternion(position: Vector3, target: Vector3, out: Quaternion): void {
    this.lookMatrix.lookAt(position, target, WORLD_UP);
    out.setFromRotationMatrix(this.lookMatrix);
  }

  private directionToTarget(quaternion: Quaternion, out: Vector3): Vector3 {
    return out.set(0, 0, -1).applyQuaternion(quaternion).add(this.camera.position);
  }

  private getPosition(id: string, out: Vector3): Vector3 {
    const body = this.worldBodies.get(id);
    return body ? body.getPosition(out) : out.set(0, 0, 0);
  }

  dispose(): void {
    // Camera owns no GPU resources.
  }
}
