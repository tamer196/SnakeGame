/**
 * Keyboard focus for the menu scenes.
 *
 * `Button` deliberately owns no focus, so each scene keeps a {@link MenuFocus}
 * over its own button list. The model is pure (no Pixi) and so is testable.
 *
 * UX spec section 4:
 *  - arrows / Tab / Shift+Tab move focus, Enter or Space activates;
 *  - focus is only *shown* after a key press, and hides again when the pointer
 *    moves, so there is never a second highlight beside the hover look;
 *  - the focused button gets a 3 px white ring 4 px outside it plus a cyan
 *    chevron on its left, so focus never relies on colour alone.
 */

import { Container, Graphics } from "pixi.js";

import type { UiKeyEvent } from "../app/Game";
import { UI_WHITE, toHex } from "../core/palette";

export interface FocusRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type FocusAction = "activate" | null;

export class MenuFocus {
  /** Index into the scene's current button list. */
  index = 0;
  /** Set when focus moved since the last {@link consumeMoved}, for announcements. */
  private moved = false;
  /** Whether the ring is drawn: true after a key press, false after a pointer move. */
  visible = false;

  /** The primary action's index: where focus starts and returns to. */
  private home = 0;

  /** Reset on scene entry; `start` is the primary action's index. */
  reset(start = 0): void {
    this.home = start;
    this.index = start;
    this.visible = false;
    this.moved = false;
  }

  /** Show the ring where it is, without moving it (and announce that spot). */
  show(): void {
    this.visible = true;
    this.moved = true;
  }

  /** True once after each keyboard move of the focus. */
  consumeMoved(): boolean {
    const was = this.moved;
    this.moved = false;
    return was;
  }

  /**
   * The pointer moved: hide the ring so only the hover look shows, and send
   * focus home, so a later Enter can only ever mean the primary action and
   * never an item the player can no longer see marked.
   */
  pointerMoved(): void {
    this.visible = false;
    this.index = this.home;
  }

  /** Keep the index valid when the button list shrinks or grows. */
  clamp(count: number): void {
    if (count <= 0) this.index = 0;
    else this.index = Math.min(Math.max(this.index, 0), count - 1);
  }

  /**
   * Feed one key-down edge. Returns "activate" for Enter/Space when the
   * caller should fire the focused button, otherwise null. Navigation keys
   * move the index (wrapping) and reveal the ring.
   *
   * `horizontal` lets a scene keep Left/Right for itself (Settings uses them
   * to step the display mode).
   */
  handle(ev: UiKeyEvent, count: number, shift = false, horizontal = true): FocusAction {
    if (ev.type !== "down" || ev.repeat || count <= 0) return null;
    switch (ev.key) {
      case "ArrowDown":
      case "ArrowRight":
        if (ev.key === "ArrowRight" && !horizontal) return null;
        this.move(1, count);
        return null;
      case "ArrowUp":
      case "ArrowLeft":
        if (ev.key === "ArrowLeft" && !horizontal) return null;
        this.move(-1, count);
        return null;
      case "Tab":
        // Shift travels on the event: a quick Shift+Tab can finish inside one
        // frame, when `keysDown` has already forgotten the Shift.
        this.move(shift || ev.shift === true ? -1 : 1, count);
        return null;
      case "Enter":
      case " ":
        this.visible = true;
        this.clamp(count);
        return "activate";
      default:
        return null;
    }
  }

  private move(delta: number, count: number): void {
    this.clamp(count);
    // The first key press only reveals the ring, on the item focus is already
    // on (the primary action), so PLAY and RESUME are shown before they are left.
    if (!this.visible) {
      this.show();
      return;
    }
    this.index = (this.index + delta + count) % count;
    this.moved = true;
  }
}

/** Ring offset and widths, from the spec: 3 px ring, 4 px outside the button. */
export const RING_WIDTH = 3;
export const RING_GAP = 4;
const CHEVRON_W = 11;
const CHEVRON_H = 16;
const CHEVRON_CYAN = 0x00ecff;
const CHEVRON_DANGER = 0xff546c;

/** Draws the focus ring and chevron over a button's rect. */
export class FocusRing {
  readonly root = new Container();
  private readonly g = new Graphics();

  constructor() {
    this.root.addChild(this.g);
    this.root.visible = false;
  }

  /** Draw around `rect`, or hide when `rect` is null. */
  draw(rect: FocusRect | null, danger = false): void {
    this.g.clear();
    this.root.visible = rect !== null;
    if (!rect) return;
    const o = RING_GAP + RING_WIDTH / 2;
    this.g
      .roundRect(rect.x - o, rect.y - o, rect.w + o * 2, rect.h + o * 2, 12)
      .stroke({ color: toHex(UI_WHITE), width: RING_WIDTH, alpha: 1 });
    // Chevron "▸", just inside the ring on the left, drawn as a triangle so no
    // font has to carry the glyph.
    const cx = rect.x + 8;
    const cy = rect.y + rect.h / 2;
    this.g
      .poly([cx, cy - CHEVRON_H / 2, cx + CHEVRON_W, cy, cx, cy + CHEVRON_H / 2])
      .fill({ color: danger ? CHEVRON_DANGER : CHEVRON_CYAN });
  }
}
