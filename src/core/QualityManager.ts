import type { QualityState } from '../types';
import { clamp } from '../utils/math';

type Mode = 'auto' | 'high' | 'low';
type Tier = 'high' | 'balanced' | 'low';

/**
 * Adaptive resolution / detail governor. Auto mode watches a smoothed frame
 * time and steps down in stages, then slowly recovers when there is headroom.
 */
export class QualityManager {
  mode: Mode = 'auto';
  tier: Tier = 'high';

  private fps = 60;
  private sampleTime = 0;
  private cooldown = 2.4;
  private warmup = 2.5;
  private baseDpr = Math.min(window.devicePixelRatio || 1, 2);
  private readonly mobile: boolean;

  constructor(initialMode: Mode = 'auto') {
    this.mobile = window.matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints ?? 0) > 1;
    if (this.mobile) {
      this.tier = 'balanced';
      this.baseDpr = Math.min(this.baseDpr, 1.25);
    }
    this.mode = initialMode;
    if (initialMode === 'high') this.tier = 'high';
    if (initialMode === 'low') this.tier = 'low';
  }

  get state(): QualityState {
    return {
      mode: this.mode,
      effective: this.tier,
      pixelRatio: this.pixelRatio,
    };
  }

  get pixelRatio(): number {
    if (this.mode === 'low' || this.tier === 'low') return 0.72;
    if (this.mode === 'high' || this.tier === 'high') return Math.min(this.baseDpr, this.mobile ? 1.2 : 1.5);
    return Math.min(this.baseDpr, 1.0);
  }

  cycle(): QualityState {
    if (this.mode === 'auto') {
      this.mode = 'high';
      this.tier = 'high';
    } else if (this.mode === 'high') {
      this.mode = 'low';
      this.tier = 'low';
    } else {
      this.mode = 'auto';
      this.tier = this.mobile ? 'balanced' : 'high';
    }
    this.resetSampling();
    return this.state;
  }

  setMode(mode: Mode): QualityState {
    this.mode = mode;
    if (mode === 'high') this.tier = 'high';
    else if (mode === 'low') this.tier = 'low';
    else this.tier = this.mobile ? 'balanced' : 'high';
    this.resetSampling();
    return this.state;
  }

  update(rawDt: number):QualityState | null {
    if (this.mode !== 'auto') return null;
    const dt = clamp(rawDt, 0.001, 0.2);
    this.fps = this.fps * 0.93 + (1 / dt) * 0.07;

    if (this.warmup > 0) {
      this.warmup -= dt;
      return null;
    }
    this.cooldown -= dt;
    this.sampleTime += dt;

    if (this.sampleTime < 1.25) return null;
    this.sampleTime = 0;

    let next: Tier = this.tier;
    if (this.fps < 45 && this.cooldown <= 0) {
      if (this.tier === 'high') next = this.fps < 32 ? 'low' : 'balanced';
      else if (this.tier === 'balanced') next = 'low';
    } else if (this.fps > 57) {
      if (this.tier === 'low') next = 'balanced';
      else if (this.tier === 'balanced') next = 'high';
    }

    if (next !== this.tier) {
      const downgrade = (this.tier === 'high' && next !== 'high') || (this.tier === 'balanced' && next === 'low');
      this.tier = next;
      this.cooldown = downgrade ? 3.5 : 9;
      return this.state;
    }

    return null;
  }

  private resetSampling(): void {
    this.fps = 60;
    this.sampleTime = 0;
    this.cooldown = 2.0;
  }
}
