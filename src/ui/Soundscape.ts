/**
 * Procedural deep-field ambience. No audio files — three detuned drones, a
 * slow wind bed and occasional distant bells, all fed through a generated
 * convolution reverb. Starts muted and only awakens on a user gesture.
 */
export class Soundscape {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private bus: GainNode | null = null;
  private enabled = false;
  private bellTimer = 0;

  get isEnabled(): boolean {
    return this.enabled;
  }

  async toggle(): Promise<boolean> {
    return this.setEnabled(!this.enabled);
  }

  async setEnabled(next: boolean): Promise<boolean> {
    if (next === this.enabled) return this.enabled;

    if (next) {
      try {
        const context = await this.ensureContext();
        if (!context) return false;
        await context.resume();
        this.enabled = true;
        this.master?.gain.cancelScheduledValues(context.currentTime);
        this.master?.gain.linearRampToValueAtTime(0.82, context.currentTime + 3.2);
        this.scheduleBell(4);
      } catch {
        this.enabled = false;
      }
    } else {
      this.enabled = false;
      window.clearTimeout(this.bellTimer);
      if (this.context && this.master) {
        const now = this.context.currentTime;
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setValueAtTime(this.master.gain.value, now);
        this.master.gain.linearRampToValueAtTime(0.0001, now + 1.2);
      }
    }

    return this.enabled;
  }

  /** A low, physical swell used when the black-hole sequence begins. */
  surge(strength = 1): void {
    if (!this.enabled || !this.context || !this.bus || !this.master) return;
    const context = this.context;
    const now = context.currentTime;

    const osc = context.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(44, now);
    osc.frequency.exponentialRampToValueAtTime(33, now + 5.5);

    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.09 * strength, now + 1.6);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 7.2);

    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 140;

    osc.connect(gain).connect(filter).connect(this.bus);
    osc.start(now);
    osc.stop(now + 7.4);

    const noise = context.createBufferSource();
    noise.buffer = this.makeNoiseBuffer(context, 5);
    noise.loop = true;
    const noiseGain = context.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.linearRampToValueAtTime(0.018 * strength, now + 2.4);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 6.4);
    const noiseFilter = context.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 74;
    noiseFilter.Q.value = 0.8;
    noise.connect(noiseFilter).connect(noiseGain).connect(this.bus);
    noise.start(now);
    noise.stop(now + 6.8);
  }

  private async ensureContext(): Promise<AudioContext | null> {
    if (this.context) return this.context;
    const AudioContextClass = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return null;

    const context = new AudioContextClass();
    this.context = context;

    const master = context.createGain();
    master.gain.value = 0.0001;
    this.master = master;

    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -22;
    compressor.knee.value = 24;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.25;
    compressor.release.value = 2.5;

    master.connect(compressor).connect(context.destination);

    const bus = context.createGain();
    bus.gain.value = 0.9;
    this.bus = bus;

    const dry = context.createGain();
    dry.gain.value = 0.7;
    bus.connect(dry).connect(master);

    const convolver = context.createConvolver();
    convolver.buffer = this.makeImpulse(context, 4.6, 2.8);
    const wet = context.createGain();
    wet.gain.value = 0.62;
    bus.connect(convolver).connect(wet).connect(master);

    this.buildDrone(context, bus);
    this.buildWind(context, bus);
    return context;
  }

  private buildDrone(context: AudioContext, destination: AudioNode): void {
    const lowpass = context.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 620;
    lowpass.Q.value = 0.4;
    lowpass.connect(destination);

    const voices: Array<[number, number, OscillatorType, number]> = [
      [55, 0.032, 'sine', -0.35],
      [82.41, 0.02, 'sine', 0.2],
      [110, 0.012, 'triangle', 0.55],
      [164.81, 0.006, 'sine', -0.65],
    ];

    for (const [frequency, gainAmount, type, pan] of voices) {
      const oscillator = context.createOscillator();
      oscillator.type = type;
      oscillator.frequency.value = frequency;
      oscillator.detune.value = (Math.random() - 0.5) * 7;

      const gain = context.createGain();
      gain.gain.value = gainAmount;

      const panner = context.createStereoPanner();
      panner.pan.value = pan;

      oscillator.connect(gain).connect(panner).connect(lowpass);
      oscillator.start();

      // Very slow amplitude breathing.
      const lfo = context.createOscillator();
      lfo.frequency.value = 0.018 + Math.random() * 0.035;
      const lfoGain = context.createGain();
      lfoGain.gain.value = gainAmount * 0.36;
      lfo.connect(lfoGain).connect(gain.gain);
      lfo.start();
    }

    // A high, glassy overtone, just at the threshold of hearing.
    const shimmer = context.createOscillator();
    shimmer.type = 'sine';
    shimmer.frequency.value = 440;
    shimmer.detune.value = -4;
    const shimmerGain = context.createGain();
    shimmerGain.gain.value = 0.0028;
    const shimmerPan = context.createStereoPanner();
    shimmerPan.pan.value = 0.7;
    const shimmerLfo = context.createOscillator();
    shimmerLfo.frequency.value = 0.047;
    const shimmerLfoGain = context.createGain();
    shimmerLfoGain.gain.value = 0.0022;
    shimmerLfo.connect(shimmerLfoGain).connect(shimmerGain.gain);
    shimmer.connect(shimmerGain).connect(shimmerPan).connect(destination);
    shimmer.start();
    shimmerLfo.start();
  }

  private buildWind(context: AudioContext, destination: AudioNode): void {
    const source = context.createBufferSource();
    source.buffer = this.makeNoiseBuffer(context, 7);
    source.loop = true;

    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 280;
    filter.Q.value = 0.6;

    const gain = context.createGain();
    gain.gain.value = 0.016;

    const panner = context.createStereoPanner();
    panner.pan.value = 0;

    const lfo = context.createOscillator();
    lfo.frequency.value = 0.012;
    const lfoGain = context.createGain();
    lfoGain.gain.value = 0.012;
    lfo.connect(lfoGain).connect(gain.gain);

    const panLfo = context.createOscillator();
    panLfo.frequency.value = 0.021;
    const panLfoGain = context.createGain();
    panLfoGain.gain.value = 0.6;
    panLfo.connect(panLfoGain).connect(panner.pan);

    source.connect(filter).connect(gain).connect(panner).connect(destination);
    source.start();
    lfo.start();
    panLfo.start();
  }

  private scheduleBell(delaySeconds: number): void {
    window.clearTimeout(this.bellTimer);
    if (!this.enabled) return;
    this.bellTimer = window.setTimeout(() => {
      if (!this.enabled) return;
      this.playBell();
      this.scheduleBell(16 + Math.random() * 22);
    }, delaySeconds * 1000);
  }

  private playBell(): void {
    const context = this.context;
    const bus = this.bus;
    if (!context || !bus) return;

    const scale = [220, 246.94, 293.66, 329.63, 392, 440];
    const base = scale[Math.floor(Math.random() * scale.length)];
    const now = context.currentTime + 0.05;

    [1, 2.01, 3.02].forEach((ratio, index) => {
      const osc = context.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = base * ratio;
      osc.detune.value = (Math.random() - 0.5) * 5;

      const gain = context.createGain();
      const peak = 0.014 / (index + 1);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 6.5 + index * 2.2);

      const panner = context.createStereoPanner();
      panner.pan.value = (Math.random() - 0.5) * 1.2;

      osc.connect(gain).connect(panner).connect(bus);
      osc.start(now);
      osc.stop(now + 10 + index * 2);
    });
  }

  private makeImpulse(context: AudioContext, seconds: number, decay: number): AudioBuffer {
    const rate = context.sampleRate;
    const length = Math.floor(rate * seconds);
    const buffer = context.createBuffer(2, length, rate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * 0.7;
      }
    }
    return buffer;
  }

  private makeNoiseBuffer(context: AudioContext, seconds: number): AudioBuffer {
    const rate = context.sampleRate;
    const length = Math.floor(rate * seconds);
    const buffer = context.createBuffer(2, length, rate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      let last = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.5;
      }
    }
    return buffer;
  }

  async dispose(): Promise<void> {
    this.enabled = false;
    window.clearTimeout(this.bellTimer);
    if (this.context) {
      try {
        await this.context.close();
      } catch {
        // Context may already be closed.
      }
      this.context = null;
    }
  }
}
