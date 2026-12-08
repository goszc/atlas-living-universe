export interface InputHandlers {
  onPointer: (clientX: number, clientY: number, ndcX: number, ndcY: number, overCanvas: boolean) => void;
  onDragStart: () => void;
  onDrag: (dx: number, dy: number) => void;
  onDragEnd: () => void;
  onWheel: (delta: number) => void;
  onTap: (clientX: number, clientY: number, ndcX: number, ndcY: number) => void;
  onPointerLeave: () => void;
  onFreeFlightIntent: () => void;
  onKey: (action: 'next' | 'prev' | 'pause' | 'autopilot' | 'home' | 'escape' | 'quality' | 'free' | 'genesis') => void;
}

/**
 * Raw pointer / wheel / keyboard adapter. Keeps hit-testing and camera logic
 * out of the DOM layer; the canvas can be replaced without touching input.
 */
export class InputController {
  private readonly canvas: HTMLCanvasElement;
  private readonly handlers: InputHandlers;
  private pointerDown = false;
  private dragStarted = false;
  private downX = 0;
  private downY = 0;
  private lastX = 0;
  private lastY = 0;
  private downTime = 0;
  private pointerOverCanvas = false;
  private disposed = false;
  private readonly keys = new Set<string>();

  constructor(canvas: HTMLCanvasElement, handlers: InputHandlers) {
    this.canvas = canvas;
    this.handlers = handlers;
    this.bind();
  }

  private bind(): void {
    this.canvas.addEventListener('pointerdown', this.handlePointerDown, { passive: false });
    window.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    window.addEventListener('pointerup', this.handlePointerUp, { passive: true });
    window.addEventListener('pointercancel', this.handlePointerUp, { passive: true });
    window.addEventListener('wheel', this.handleWheel, { passive: false });
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    this.canvas.addEventListener('pointerenter', this.handleEnter);
    this.canvas.addEventListener('pointerleave', this.handleLeave);
    document.addEventListener('visibilitychange', this.handleVisibility);
  }

  private handleEnter = (): void => {
    this.pointerOverCanvas = true;
  };

  private handleLeave = (): void => {
    this.pointerOverCanvas = false;
    if (!this.pointerDown) this.handlers.onPointerLeave();
  };

  private handleVisibility = (): void => {
    if (document.hidden) {
      this.keys.clear();
      this.handlers.onPointerLeave();
    }
  };

  private handleWindowBlur = (): void => {
    this.keys.clear();
  };

  getMovementAxes(): { forward: number; right: number; up: number; boost: boolean } {
    const has = (code: string) => this.keys.has(code);
    return {
      forward: (has('KeyW') ? 1 : 0) - (has('KeyS') ? 1 : 0),
      right: (has('KeyD') ? 1 : 0) - (has('KeyA') ? 1 : 0),
      up: (has('KeyE') ? 1 : 0) - (has('KeyQ') ? 1 : 0),
      boost: has('ShiftLeft') || has('ShiftRight'),
    };
  }

  private handlePointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    this.pointerDown = true;
    this.dragStarted = false;
    this.downX = event.clientX;
    this.downY = event.clientY;
    this.lastX = event.clientX;
    this.lastY = event.clientY;
    this.downTime = performance.now();
    this.canvas.setPointerCapture?.(event.pointerId);
    this.handlers.onDragStart();
    event.preventDefault();
  };

  private handlePointerMove = (event: PointerEvent): void => {
    const rect = this.canvas.getBoundingClientRect();
    const ndcX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    const overCanvas = event.target === this.canvas;

    if (event.target === this.canvas) this.pointerOverCanvas = true;

    if (this.pointerDown) {
      const dx = event.clientX - this.lastX;
      const dy = event.clientY - this.lastY;
      const totalMove = Math.hypot(event.clientX - this.downX, event.clientY - this.downY);

      if (!this.dragStarted && totalMove > 4) {
        this.dragStarted = true;
      }
      if (this.dragStarted) {
        this.handlers.onDrag(dx, dy);
      }
      this.lastX = event.clientX;
      this.lastY = event.clientY;
    }

    this.handlers.onPointer(event.clientX, event.clientY, ndcX, ndcY, overCanvas && this.pointerOverCanvas);
  };

  private handlePointerUp = (event: PointerEvent): void => {
    if (!this.pointerDown) return;
    this.pointerDown = false;
    const wasDrag = this.dragStarted;
    const elapsed = performance.now() - this.downTime;
    this.handlers.onDragEnd();

    if (!wasDrag && elapsed < 650) {
      const rect = this.canvas.getBoundingClientRect();
      if (
        event.clientX >= rect.left &&
        event.clientX <= rect.right &&
        event.clientY >= rect.top &&
        event.clientY <= rect.bottom
      ) {
        const ndcX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        const ndcY = -((event.clientY - rect.top) / rect.height) * 2 + 1;
        this.handlers.onTap(event.clientX, event.clientY, ndcX, ndcY);
      }
    }
    this.dragStarted = false;
  };

  private handleWheel = (event: WheelEvent): void => {
    const target = event.target as HTMLElement | null;
    if (target?.closest('.dossier')) return;
    event.preventDefault();
    let delta = event.deltaY;
    if (event.deltaMode === 1) delta *= 16;
    else if (event.deltaMode === 2) delta *= window.innerHeight;
    const capped = Math.max(-260, Math.min(260, delta));
    this.handlers.onWheel(capped);
  };

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented) return;
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;

    const movementCodes = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ShiftLeft', 'ShiftRight']);
    if (movementCodes.has(event.code)) {
      this.keys.add(event.code);
      if (!event.repeat && event.code !== 'ShiftLeft' && event.code !== 'ShiftRight') {
        this.handlers.onFreeFlightIntent();
      }
    }

    switch (event.code) {
      case 'ArrowDown':
      case 'ArrowRight':
      case 'PageDown':
        this.handlers.onKey('next');
        event.preventDefault();
        break;
      case 'ArrowUp':
      case 'ArrowLeft':
      case 'PageUp':
        this.handlers.onKey('prev');
        event.preventDefault();
        break;
      case 'Space':
        this.handlers.onKey('pause');
        event.preventDefault();
        break;
      case 'KeyO':
        this.handlers.onKey('autopilot');
        break;
      case 'KeyH':
      case 'Home':
        this.handlers.onKey('home');
        break;
      case 'KeyV':
        this.handlers.onKey('quality');
        break;
      case 'KeyF':
        this.handlers.onKey('free');
        break;
      case 'KeyG':
        this.handlers.onKey('genesis');
        break;
      case 'Escape':
        this.handlers.onKey('escape');
        break;
      default:
        break;
    }
  };

  private handleKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    window.removeEventListener('wheel', this.handleWheel);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    this.canvas.removeEventListener('pointerenter', this.handleEnter);
    this.canvas.removeEventListener('pointerleave', this.handleLeave);
    document.removeEventListener('visibilitychange', this.handleVisibility);
  }
}
