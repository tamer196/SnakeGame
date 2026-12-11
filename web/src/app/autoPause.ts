/**
 * Auto-pause: a round must not run on while nobody is looking at it.
 *
 * Fires when the tab becomes hidden (`visibilitychange`) or the window loses
 * focus (`blur`). It only records the request; the gameplay scene consumes it
 * on its next frame, so the pause is pushed from inside the normal update and
 * never mid-event. Resuming is never automatic.
 *
 * The event sources are injected so the logic is testable without a browser.
 */

export interface DocumentLike {
  hidden: boolean;
  addEventListener(type: "visibilitychange", fn: () => void): void;
  removeEventListener(type: "visibilitychange", fn: () => void): void;
}

export interface WindowLike {
  addEventListener(type: "blur", fn: () => void): void;
  removeEventListener(type: "blur", fn: () => void): void;
}

export class AutoPause {
  private requested = false;
  private armed = false;

  constructor(
    private readonly doc: DocumentLike,
    private readonly win: WindowLike,
    /**
     * Whether a pause may be requested right now. False while an overlay is up
     * or the round is over, so a tab switch in the pause menu cannot queue a
     * second pause that fires the moment the player resumes.
     */
    private readonly isActive: () => boolean = () => true,
  ) {}

  private readonly onVisibility = (): void => {
    if (this.doc.hidden) this.request();
  };

  private readonly onBlur = (): void => this.request();

  private request(): void {
    if (this.armed && this.isActive()) this.requested = true;
  }

  /** Start listening. Safe to call twice. Clears any stale request. */
  arm(): void {
    this.requested = false;
    if (this.armed) return;
    this.armed = true;
    this.doc.addEventListener("visibilitychange", this.onVisibility);
    this.win.addEventListener("blur", this.onBlur);
  }

  /** Stop listening and forget any pending request. */
  disarm(): void {
    this.requested = false;
    if (!this.armed) return;
    this.armed = false;
    this.doc.removeEventListener("visibilitychange", this.onVisibility);
    this.win.removeEventListener("blur", this.onBlur);
  }

  /** True once per request; reading it clears it. */
  consume(): boolean {
    const was = this.requested;
    this.requested = false;
    return was;
  }

  /** Drop a pending request without acting on it (round over, overlay up). */
  clear(): void {
    this.requested = false;
  }
}
