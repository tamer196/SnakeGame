/**
 * Touch hit areas for the HUD strip buttons (UX spec section 9).
 *
 * At the smallest phone scale, about 0.54, 44 CSS px is 82 design px. The strip
 * is 78 tall, so the areas run its full height and widen sideways; they never
 * reach the arena, and the two never overlap.
 */

import type { RectLike } from "../Button";

/** Minimum touch target in design px at the smallest phone scale. */
export const MIN_TOUCH_DESIGN_PX = 82;

/** `gameplay.py:133`. The pause button's drawn rect, inside the HUD strip. */
export const PAUSE_RECT: RectLike = { x: 886, y: 32, w: 70, h: 38 };
export const PAUSE_HIT: RectLike = { x: 872, y: 0, w: 86, h: 78 };

/**
 * The mute button: 44 design px as the spec says, icon-only, right of PAUSE.
 * The real strip is full left of PAUSE (lives, then the combo badge at x = 812).
 */
export const SOUND_RECT: RectLike = { x: 970, y: 30, w: 44, h: 44 };
export const SOUND_HIT: RectLike = { x: 958, y: 0, w: 82, h: 78 };
