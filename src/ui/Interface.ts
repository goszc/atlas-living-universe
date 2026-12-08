import { SECTIONS } from '../data/bodies';
import type { CelestialMeta, QualityState } from '../types';
import { clamp } from '../utils/math';

export interface InterfaceHandlers {
  onEnter: () => void;
  onSection: (index: number) => void;
  onAction: (action: 'audio' | 'autopilot' | 'pause' | 'home' | 'quality' | 'free' | 'genesis') => void;
  onDossierClose: () => void;
  onDossierAction: () => void;
  onEntryReturn: () => void;
  onGenesis: () => void;
}

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`ATLAS: missing #${id}`);
  return element as T;
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0');
}

/**
 * Editorial interface. Deliberately thin: captions, an identification label,
 * the observation dossier and a handful of quiet controls.
 */
export class Interface {
  private readonly handlers: InterfaceHandlers;
  private readonly loaderFill = byId('loader-fill');
  private readonly loaderPct = byId('loader-pct');
  private readonly loaderStatus = byId('loader-status');
  private readonly intro = byId('intro');
  private readonly enterButton = byId<HTMLButtonElement>('enter');
  private readonly introHint = byId('intro-hint');
  private readonly caption = byId('caption');
  private readonly captionNumber = byId('caption-number');
  private readonly captionTitle = byId('caption-title');
  private readonly captionSub = byId('caption-sub');
  private readonly captionTotal = byId('caption-total');
  private readonly flight = byId('flight');
  private readonly flightSpeedValue = byId('flight-speed');
  private readonly entry = byId('entry');
  private readonly entryStage = byId('entry-stage');
  private readonly entryFinal = byId('entry-final');
  private readonly genesis = byId('genesis');
  private readonly genesisStage = byId('genesis-stage');
  private readonly introGenesis = byId<HTMLButtonElement>('intro-genesis');
  private readonly rail = byId('rail');
  private readonly scrollCue = byId('scroll-cue');
  private readonly topbarCoord = byId('topbar-coord');
  private readonly label = byId('object-label');
  private readonly labelIndex = byId('label-index');
  private readonly labelName = byId('label-name');
  private readonly labelType = byId('label-type');
  private readonly dossier = byId('dossier');
  private readonly dossierKicker = byId('dossier-kicker');
  private readonly dossierTitle = byId('dossier-title');
  private readonly dossierClass = byId('dossier-class');
  private readonly dossierDesc = byId('dossier-desc');
  private readonly dataDistance = byId('data-distance');
  private readonly dataDiameter = byId('data-diameter');
  private readonly dataPeriod = byId('data-period');
  private readonly dataSignature = byId('data-signature');
  private readonly dossierClose = byId<HTMLButtonElement>('dossier-close');
  private readonly dossierAction = byId<HTMLButtonElement>('dossier-action');
  private readonly qualityLabel = byId('quality-label');
  private readonly sequenceNote = byId('sequence-note');
  private readonly sequenceText = byId('sequence-text');
  private readonly flashEl = byId('flash');
  private readonly toastEl = byId('toast');
  private readonly audioButton = document.querySelector<HTMLButtonElement>('[data-action="audio"]');
  private readonly pauseButton = document.querySelector<HTMLButtonElement>('[data-action="pause"]');
  private readonly autopilotButton = document.querySelector<HTMLButtonElement>('[data-action="autopilot"]');
  private readonly freeButton = document.querySelector<HTMLButtonElement>('[data-action="free"]');
  private readonly railButtons: HTMLButtonElement[] = [];
  private sectionIndex = -1;
  private entered = false;
  private ready = false;
  private interacted = false;
  private labelId: string | null = null;
  private captionTimer = 0;
  private toastTimer = 0;
  private flashTimer = 0;
  private hintTimer = 0;
  private dossierOpen = false;
  private sequenceOn = false;
  private free = false;

  constructor(handlers: InterfaceHandlers) {
    this.handlers = handlers;
    this.captionTotal.textContent = pad(SECTIONS.length);
    this.buildRail();
    this.bind();
    this.setSection(0, true);
  }

  private buildRail(): void {
    this.rail.replaceChildren();
    SECTIONS.forEach((section, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'rail__item';
      button.setAttribute('aria-label', `Observe ${section.title.toLowerCase()}`);
      button.title = `${pad(index + 1)} · ${section.title}`;

      const number = document.createElement('span');
      number.className = 'rail__index';
      number.textContent = pad(index + 1);
      const line = document.createElement('i');
      button.append(number, line);
      button.addEventListener('click', () => this.handlers.onSection(index));
      this.rail.appendChild(button);
      this.railButtons.push(button);
    });
  }

  private bind(): void {
    this.enterButton.addEventListener('click', () => {
      if (!this.ready || this.entered) return;
      this.entered = true;
      this.enterButton.disabled = true;
      this.handlers.onEnter();
    });

    document.querySelectorAll<HTMLButtonElement>('.control[data-action]').forEach((button) => {
      button.addEventListener('click', () => {
        const action = button.dataset.action as
          | 'audio'
          | 'autopilot'
          | 'pause'
          | 'home'
          | 'quality'
          | 'free'
          | 'genesis'
          | undefined;
        if (action) this.handlers.onAction(action);
      });
    });

    byId('home-brand').addEventListener('click', () => this.handlers.onAction('home'));
    this.dossierClose.addEventListener('click', () => this.handlers.onDossierClose());
    this.dossierAction.addEventListener('click', () => this.handlers.onDossierAction());
    byId('flight-exit').addEventListener('click', () => this.handlers.onAction('free'));
    byId('entry-return').addEventListener('click', () => this.handlers.onEntryReturn());
    this.introGenesis.addEventListener('click', () => this.handlers.onGenesis());
  }

  setLoading(progress: number, status: string): void {
    const pct = clamp(progress, 0, 1);
    this.loaderFill.style.width = `${(pct * 100).toFixed(1)}%`;
    this.loaderPct.textContent = pad(Math.round(pct * 100));
    this.loaderStatus.textContent = status.toUpperCase();
  }

  markReady(): void {
    if (this.ready) return;
    this.ready = true;
    document.body.classList.remove('is-loading');
    document.body.classList.add('is-intro');
    this.enterButton.disabled = false;
    this.introHint.textContent = 'AN INTERACTIVE FIELD RECORDING';

    window.setTimeout(() => {
      this.intro.classList.add('is-ready');
    }, 420);

    this.intro.style.pointerEvents = 'none';
    this.enterButton.style.pointerEvents = 'auto';
  }

  enterExperience(): void {
    document.body.classList.remove('is-intro');
    document.body.classList.add('is-live');
    this.intro.setAttribute('aria-hidden', 'true');
    this.intro.classList.remove('is-ready');
    this.setSection(0, true);

    this.hintTimer = window.setTimeout(() => {
      this.showToast('HOVER TO IDENTIFY / WASD TO FLY', 4400);
    }, 7200);
  }

  setSection(index: number, immediate = false): void {
    const section = SECTIONS[index];
    if (!section) return;
    const changed = index !== this.sectionIndex;
    this.sectionIndex = index;

    this.railButtons.forEach((button, i) => {
      button.classList.toggle('is-active', i === index);
      button.setAttribute('aria-current', i === index ? 'step' : 'false');
    });

    this.captionNumber.textContent = pad(index + 1);
    this.topbarCoord.textContent = `DEEP FIELD · SECTOR ${pad(index + 1)}`;
    this.scrollCue.classList.toggle('is-hidden', this.interacted || index > 0);

    if (!changed && !immediate) return;
    if (immediate) {
      this.captionTitle.textContent = section.title;
      this.captionSub.textContent = section.subtitle;
      this.caption.classList.remove('is-out');
      return;
    }

    this.caption.classList.add('is-out');
    window.clearTimeout(this.captionTimer);
    this.captionTimer = window.setTimeout(() => {
      this.captionTitle.textContent = section.title;
      this.captionSub.textContent = section.subtitle;
      this.caption.classList.remove('is-out');
    }, 190);
  }

  markInteracted(): void {
    if (this.interacted) return;
    this.interacted = true;
    this.scrollCue.classList.add('is-hidden');
  }

  showLabel(meta: CelestialMeta, x: number, y: number, flipped: boolean): void {
    if (this.labelId !== meta.id) {
      this.labelIndex.textContent = pad(meta.index);
      this.labelName.textContent = meta.name;
      this.labelType.textContent = meta.type;
      this.labelId = meta.id;
    }
    this.label.classList.toggle('is-flipped', flipped);
    const px = clamp(x, 90, window.innerWidth - 90);
    const py = clamp(y, 92, window.innerHeight - 96);
    const anchorX = flipped ? px - 13 : px + 13;
    this.label.style.transform = `translate3d(${anchorX}px, ${py}px, 0) translate(${flipped ? '-100%' : '0'}, -50%)`;
    this.label.classList.add('is-visible');
    document.body.classList.add('is-hovering-object');
  }

  hideLabel(): void {
    this.label.classList.remove('is-visible');
    this.labelId = null;
    document.body.classList.remove('is-hovering-object');
  }

  openDossier(meta: CelestialMeta): void {
    this.dossierKicker.textContent = `OBSERVATION ${pad(meta.index)}`;
    this.dossierTitle.textContent = meta.name;
    this.dossierClass.textContent = meta.type;
    this.dossierDesc.textContent = meta.description;
    const actionLabel = this.dossierAction.querySelector('span');
    if (actionLabel) {
      actionLabel.textContent = meta.id === 'vesper' ? 'CROSS THE EVENT HORIZON' : 'RESUME THE JOURNEY';
    }
    this.dataDistance.textContent = meta.distance;
    this.dataDiameter.textContent = meta.diameter;
    this.dataPeriod.textContent = meta.period;
    this.dataSignature.textContent = meta.signature;
    this.dataSignature.title = meta.designation;
    this.dossierOpen = true;
    if (!this.free) this.topbarCoord.textContent = `OBSERVATION ? ${meta.name}`;
    document.body.classList.add('has-dossier');
    this.dossier.setAttribute('aria-hidden', 'false');
    this.hideLabel();
  }

  closeDossier(): void {
    this.dossierOpen = false;
    if (!this.free) this.topbarCoord.textContent = `DEEP FIELD ? SECTOR ${pad((this.sectionIndex >= 0 ? this.sectionIndex : 0) + 1)}`;
    document.body.classList.remove('has-dossier');
    this.dossier.setAttribute('aria-hidden', 'true');
  }

  isDossierOpen(): boolean {
    return this.dossierOpen;
  }

  setAudio(on: boolean): void {
    this.audioButton?.setAttribute('aria-pressed', String(on));
    this.audioButton?.setAttribute('aria-label', on ? 'Mute sound' : 'Enable sound');
  }

  setPaused(on: boolean): void {
    this.pauseButton?.setAttribute('aria-pressed', String(on));
    this.pauseButton?.setAttribute('aria-label', on ? 'Resume universe' : 'Pause universe');
    document.body.classList.toggle('is-paused', on);
  }

  setAutopilot(on: boolean): void {
    this.autopilotButton?.setAttribute('aria-pressed', String(on));
  }

  setFreeFlight(on: boolean): void {
    this.free = on;
    document.body.classList.toggle('is-free', on);
    this.freeButton?.setAttribute('aria-pressed', String(on));
    this.freeButton?.setAttribute('aria-label', on ? 'Leave free flight' : 'Toggle free flight');
    this.flight.setAttribute('aria-hidden', String(!on));
    if (on) {
      this.topbarCoord.textContent = 'FREE FLIGHT / WASD';
      this.hideLabel();
      window.clearTimeout(this.toastTimer);
      this.toastEl.classList.remove('is-visible');
    } else {
      this.topbarCoord.textContent = `DEEP FIELD ? SECTOR ${pad((this.sectionIndex >= 0 ? this.sectionIndex : 0) + 1)}`;
    }
  }

  setFlightSpeed(speed: number): void {
    this.flightSpeedValue.textContent = String(Math.round(speed));
  }

  setEntry(on: boolean): void {
    document.body.classList.toggle('is-entry', on);
    this.entry.setAttribute('aria-hidden', String(!on));
    this.entryFinal.classList.remove('is-visible');
    if (on) this.hideLabel();
  }

  setEntryStage(text: string): void {
    this.entryStage.textContent = text;
  }

  showEntryFinal(on: boolean): void {
    this.entryFinal.classList.toggle('is-visible', on);
  }

  setGenesis(on: boolean): void {
    document.body.classList.toggle('is-genesis', on);
    this.genesis.setAttribute('aria-hidden', String(!on));
    if (on) this.hideLabel();
  }

  setGenesisStage(text: string): void {
    this.genesisStage.textContent = text;
  }

  setQuality(state: QualityState): void {
    const labels: Record<QualityState['mode'], string> = {
      auto: 'AUTO',
      high: 'HIGH',
      low: 'ECO',
    };
    this.qualityLabel.textContent = labels[state.mode];
    const label = document.querySelector<HTMLButtonElement>('[data-action="quality"]');
    label?.setAttribute(
      'aria-label',
      `Render quality ${state.mode}. Effective detail ${state.effective}, pixel ratio ${state.pixelRatio.toFixed(2)}`,
    );
  }

  setSequence(active: boolean, text?: string): void {
    this.sequenceOn = active;
    document.body.classList.toggle('is-sequence', active);
    if (text) this.sequenceText.textContent = text;
    this.sequenceNote.setAttribute('aria-hidden', String(!active));
  }

  setSequenceText(text: string): void {
    if (!this.sequenceOn) return;
    if (this.sequenceText.textContent !== text) this.sequenceText.textContent = text;
  }

  showToast(text: string, duration = 2800): void {
    window.clearTimeout(this.toastTimer);
    this.toastEl.textContent = text;
    this.toastEl.classList.add('is-visible');
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove('is-visible');
    }, duration);
  }

  wipe(callback: () => void): void {
    window.clearTimeout(this.flashTimer);
    this.flashEl.classList.add('is-on');
    this.flashTimer = window.setTimeout(() => {
      callback();
      this.flashTimer = window.setTimeout(() => {
        this.flashEl.classList.remove('is-on');
      }, 90);
    }, 340);
  }

  setFallback(message: string): void {
    const fallback = byId('fallback');
    fallback.hidden = false;
    fallback.querySelector('span')!.textContent = message;
    document.body.classList.remove('is-loading');
  }

  dispose(): void {
    window.clearTimeout(this.captionTimer);
    window.clearTimeout(this.toastTimer);
    window.clearTimeout(this.flashTimer);
    window.clearTimeout(this.hintTimer);
  }
}
