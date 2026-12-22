/**
 * Touch hit areas for the Settings screen (UX spec section 9, PORT-65).
 *
 * At the smallest phone scale, about 0.54, 44 CSS px is 82 design px. Most
 * Settings controls are drawn 42-50 px tall and the arrows are 44 wide, so each
 * one answers pointer events over a larger rectangle than it is drawn at. Only
 * the hit rectangle grows: the drawn button, its focus ring and the colour bars
 * under the difficulty chips keep their size.
 *
 * Neighbours in a row meet edge to edge, halfway across the gap between their
 * drawn rectangles, so a tap anywhere in the row lands on exactly one control.
 * An outer end is widened only when the control is narrower than the minimum,
 * and only outward, into the empty part of its row.
 */

import * as C from "../core/config";
import { allDifficulties } from "../core/difficulty";
import { MIN_TOUCH_DESIGN_PX } from "./hud/hitAreas";
import type { RectLike } from "./Button";

const VALUE_W = 166;

/** Where the screen puts BACK: out of the CRT bezel's corner (see SettingsScene). */
export const SETTINGS_BACK_RECT: RectLike = { x: 850, y: 622, w: C.UI_BUTTON_W, h: C.UI_BUTTON_H };

/** Display mode row: the two arrows and the value between them. */
export const DISPLAY_RECTS: readonly RectLike[] = [
  { x: 536, y: 124, w: 44, h: 44 }, // <
  { x: 584, y: 124, w: VALUE_W, h: 44 }, // WINDOWED / FULLSCREEN
  { x: 754, y: 124, w: 44, h: 44 }, // >
];

export const SETTINGS_SOUND_RECT: RectLike = { x: 654, y: 404, w: VALUE_W, h: 44 };

/** The reset row's resting button, and the CANCEL / CONFIRM pair that replaces it. */
export const SETTINGS_RESET_RECT: RectLike = { x: 590, y: 623, w: 230, h: 46 };
export const CONFIRM_RECTS: readonly RectLike[] = [
  { x: 490, y: 631, w: 150, h: 46 }, // CANCEL
  { x: 652, y: 631, w: 168, h: 46 }, // CONFIRM
];

/** Difficulty chips: one per difficulty, 182 x 50 on a 194 pitch. */
export function difficultyRects(): RectLike[] {
  return allDifficulties().map((_, i) => ({ x: 58 + i * 194, y: 268, w: 182, h: 50 }));
}

/** The visual-effect switches: five of 148 x 42 on a 155 pitch. */
export const FX_COUNT = 5;
export function fxRects(): RectLike[] {
  return Array.from({ length: FX_COUNT }, (_, i) => ({ x: 58 + i * 155, y: 534, w: 148, h: 42 }));
}

/**
 * Hit rectangles for one horizontal row of controls, in the order given.
 *
 * Throws when an interior control cannot reach `min` wide: the layout has no
 * room for it, and the developer has to ask the designer (PORT-65) rather than
 * let a tap near an edge fall through to a neighbour.
 */
export function rowHits(rects: readonly RectLike[], min = MIN_TOUCH_DESIGN_PX): RectLike[] {
  const last = rects.length - 1;
  return rects.map((r, i) => {
    const prev = rects[i - 1];
    const next = rects[i + 1];
    let left = prev ? (prev.x + prev.w + r.x) / 2 : r.x;
    let right = next ? (r.x + r.w + next.x) / 2 : r.x + r.w;
    if (right - left < min) {
      if (i === 0) left = right - min;
      else if (i === last) right = left + min;
      else throw new Error(`settings hit area ${i} cannot reach ${min} design px without overlap`);
    }
    // Grow about the drawn centre, so the visual sits in the middle of its target.
    const h = Math.max(r.h, min);
    return { x: left, y: r.y + r.h / 2 - h / 2, w: right - left, h };
  });
}

/** Hit rectangles for every control on screen in one state of the reset row. */
export interface SettingsHits {
  display: RectLike[];
  chips: RectLike[];
  sound: RectLike;
  fx: RectLike[];
  reset: RectLike;
  confirm: RectLike[];
  back: RectLike;
}

export function settingsHits(): SettingsHits {
  return {
    display: rowHits(DISPLAY_RECTS),
    chips: rowHits(difficultyRects()),
    sound: rowHits([SETTINGS_SOUND_RECT])[0]!,
    fx: rowHits(fxRects()),
    reset: rowHits([SETTINGS_RESET_RECT])[0]!,
    confirm: rowHits(CONFIRM_RECTS),
    back: rowHits([SETTINGS_BACK_RECT])[0]!,
  };
}
