/**
 * PORT-65 part A: every Settings control answers a tap over at least 44 CSS px
 * (82 design px at the smallest phone scale), the drawn visuals are untouched,
 * and neighbouring hit areas meet without overlapping.
 *
 * Part B (panels open in place with MOTION off) is covered at the bottom.
 */

import { afterEach, describe, expect, it } from "vitest";

import { entranceDistance, setMotionReduced } from "../src/core/mathx";
import { ButtonState, hits, type RectLike } from "../src/ui/Button";
import { MIN_TOUCH_DESIGN_PX } from "../src/ui/hud/hitAreas";
import {
  CONFIRM_RECTS,
  DISPLAY_RECTS,
  SETTINGS_BACK_RECT,
  SETTINGS_RESET_RECT,
  SETTINGS_SOUND_RECT,
  difficultyRects,
  fxRects,
  rowHits,
  settingsHits,
} from "../src/ui/settingsHits";

const overlap = (a: RectLike, b: RectLike): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Contains the whole drawn rectangle, so the visual sits inside its target. */
const covers = (outer: RectLike, inner: RectLike): boolean =>
  outer.x <= inner.x &&
  outer.y <= inner.y &&
  outer.x + outer.w >= inner.x + inner.w &&
  outer.y + outer.h >= inner.y + inner.h;

describe("Settings touch targets", () => {
  const h = settingsHits();
  const drawn = {
    display: DISPLAY_RECTS,
    chips: difficultyRects(),
    sound: [SETTINGS_SOUND_RECT],
    fx: fxRects(),
    reset: [SETTINGS_RESET_RECT],
    confirm: CONFIRM_RECTS,
    back: [SETTINGS_BACK_RECT],
  };
  const hitList = {
    display: h.display,
    chips: h.chips,
    sound: [h.sound],
    fx: h.fx,
    reset: [h.reset],
    confirm: h.confirm,
    back: [h.back],
  };

  it("has the four difficulty chips, five switches and three arrow-row controls", () => {
    expect(h.chips).toHaveLength(4);
    expect(h.fx).toHaveLength(5);
    expect(h.display).toHaveLength(3);
  });

  for (const group of Object.keys(hitList) as Array<keyof typeof hitList>) {
    it(`${group}: every hit area is at least 82 x 82 design px and covers its drawn rectangle`, () => {
      hitList[group].forEach((area, i) => {
        expect(area.w).toBeGreaterThanOrEqual(MIN_TOUCH_DESIGN_PX);
        expect(area.h).toBeGreaterThanOrEqual(MIN_TOUCH_DESIGN_PX);
        expect(covers(area, drawn[group][i]!)).toBe(true);
      });
    });
  }

  it("the drawn rectangles are the sizes they always were", () => {
    expect(DISPLAY_RECTS.map((r) => [r.w, r.h])).toEqual([
      [44, 44],
      [166, 44],
      [44, 44],
    ]);
    expect(difficultyRects().every((r) => r.w === 182 && r.h === 50)).toBe(true);
    expect(fxRects().every((r) => r.w === 148 && r.h === 42)).toBe(true);
  });

  it("neighbours in a row meet edge to edge, with no gap and no overlap", () => {
    for (const row of [h.display, h.chips, h.fx, h.confirm]) {
      for (let i = 1; i < row.length; i++) {
        expect(row[i - 1]!.x + row[i - 1]!.w).toBe(row[i]!.x);
      }
    }
  });

  it("no two controls that are on screen together overlap", () => {
    const base = [...h.display, ...h.chips, h.sound, ...h.fx, h.reset, h.back];
    const confirming = [...h.display, ...h.chips, h.sound, ...h.fx, ...h.confirm, h.back];
    for (const set of [base, confirming]) {
      for (let i = 0; i < set.length; i++) {
        for (let j = i + 1; j < set.length; j++) {
          expect(overlap(set[i]!, set[j]!), `controls ${i} and ${j}`).toBe(false);
        }
      }
    }
  });

  it("the whole 852 x 393 screen resolves every tap to one control at most", () => {
    const all = [...h.display, ...h.chips, h.sound, ...h.fx, h.reset, ...h.confirm, h.back];
    // Reset and confirm swap, so only the resting row counts for "at most one".
    const resting = all.filter((r) => !h.confirm.includes(r));
    for (let y = 0; y < 720; y += 3) {
      for (let x = 0; x < 1280; x += 3) {
        const n = resting.filter((r) => hits(r, x, y)).length;
        expect(n).toBeLessThanOrEqual(1);
      }
    }
  });

  it("a tap near the edge of an arrow, outside its drawn rectangle, still fires it", () => {
    const [prev, , next] = h.display;
    const prevBtn = new ButtonState({ ...DISPLAY_RECTS[0]! });
    prevBtn.hitRect = prev!;
    // 30 design px left of the drawn arrow and 15 above it: the target reaches
    // 19 px past the drawn edge vertically and 36 px sideways.
    const x = DISPLAY_RECTS[0]!.x - 30;
    const y = DISPLAY_RECTS[0]!.y - 15;
    expect(hits(DISPLAY_RECTS[0]!, x, y)).toBe(false);
    prevBtn.handlePointer({ type: "down", x, y, button: 0 });
    expect(prevBtn.handlePointer({ type: "up", x, y, button: 0 })).toBe(true);

    const nextBtn = new ButtonState({ ...DISPLAY_RECTS[2]! });
    nextBtn.hitRect = next!;
    const nx = DISPLAY_RECTS[2]!.x + DISPLAY_RECTS[2]!.w + 30;
    nextBtn.handlePointer({ type: "down", x: nx, y, button: 0 });
    expect(nextBtn.handlePointer({ type: "up", x: nx, y, button: 0 })).toBe(true);
  });

  it("the gap between two chips belongs to exactly one of them", () => {
    const [a, b] = difficultyRects();
    const gapX = a!.x + a!.w + 1; // inside the 12 px gap
    const y = a!.y + a!.h / 2;
    const owners = h.chips.filter((r) => hits(r, gapX, y));
    expect(owners).toHaveLength(1);
    expect(gapX).toBeLessThan(b!.x);
  });

  it("stays inside the design space", () => {
    for (const r of [...h.display, ...h.chips, h.sound, ...h.fx, h.reset, ...h.confirm, h.back]) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(1280);
      expect(r.y + r.h).toBeLessThanOrEqual(720);
    }
  });

  it("rowHits refuses a layout with no room, instead of overlapping", () => {
    const tight: RectLike[] = [
      { x: 0, y: 0, w: 40, h: 40 },
      { x: 44, y: 0, w: 40, h: 40 },
      { x: 88, y: 0, w: 40, h: 40 },
    ];
    expect(() => rowHits(tight)).toThrow(/cannot reach 82/);
  });
});

describe("MOTION off: entrances have already arrived", () => {
  afterEach(() => setMotionReduced(false));

  it("leaves every entrance untouched with MOTION on", () => {
    setMotionReduced(false);
    for (const k of [0, 0.25, 0.5, 1]) expect(entranceDistance(k)).toBe(k);
  });

  it("reports every entrance as complete with MOTION off", () => {
    setMotionReduced(true);
    for (const k of [0, 0.25, 0.5, 1]) expect(entranceDistance(k)).toBe(1);
  });
});
