/**
 * PORT-65: Settings touch targets on a phone, and MOTION off for panel entrances.
 *
 * Settings is drawn on the canvas, so the tests read each control's geometry
 * from the scene and tap where it says, 4 design px inside the edge of the hit
 * area (which is outside the drawn rectangle).
 */

import type { Page } from "@playwright/test";
import { expect, test } from "./guards";

/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyWin = Window & { game?: any; sound?: any };

const BOOT_TIMEOUT = 100_000;

async function boot(page: Page): Promise<void> {
  await page.goto("./");
  await page.waitForFunction(() => (window as AnyWin).game?.running === true, undefined, {
    timeout: BOOT_TIMEOUT,
  });
}

async function frames(page: Page, n: number): Promise<void> {
  const start = await page.evaluate(() => (window as AnyWin).game.frame);
  await page.waitForFunction((target) => (window as AnyWin).game.frame >= target, start + n);
}

async function openSettings(page: Page): Promise<void> {
  await page.evaluate(() => (window as AnyWin).game.switchScene("settings"));
  // Class names are minified in the production build, so recognise the scene by a field it owns.
  await page.waitForFunction(() => (window as AnyWin).game.scene?.dispPrev !== undefined);
  await frames(page, 3);
}

/** Record what a tap activates, without running it (a display change would ask for fullscreen). */
async function recordActivations(page: Page): Promise<void> {
  await page.evaluate(() => {
    const scene = (window as AnyWin).game.scene;
    (window as AnyWin & { fired?: string[] }).fired = [];
    scene.activate = (key: string) => (window as AnyWin & { fired?: string[] }).fired!.push(key);
  });
}

const fired = (page: Page) => page.evaluate(() => (window as AnyWin & { fired?: string[] }).fired!);

interface Target {
  name: string;
  data: string;
  rect: { x: number; y: number; w: number; h: number };
  hit: { x: number; y: number; w: number; h: number };
}

async function targets(page: Page): Promise<Target[]> {
  return page.evaluate(() => {
    const scene = (window as AnyWin).game.scene;
    return scene
      .allButtons()
      .filter((b: any) => b.root.visible)
      .map((b: any) => ({
        name: b.getLabel(),
        data: String(b.data),
        rect: { ...b.rect },
        hit: { ...b.state.hitRect },
      }));
  });
}

async function tap(page: Page, x: number, y: number): Promise<void> {
  const p = await page.evaluate(([dx, dy]) => (window as AnyWin).game.viewport.toScreen(dx, dy), [x, y]);
  await page.touchscreen.tap(p.x, p.y);
  await frames(page, 2);
}

test.describe("Settings on a phone in landscape (852x393)", () => {
  test.use({ viewport: { width: 852, height: 393 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });

  test("the design scale is about 0.54, so every control's hit area is at least 44 CSS px", async ({ page }) => {
    await boot(page);
    await openSettings(page);
    const scale = await page.evaluate(() => (window as AnyWin).game.viewport.scale);
    expect(scale).toBeGreaterThan(0.5);
    expect(scale).toBeLessThan(0.58);
    for (const t of await targets(page)) {
      expect(t.hit.w * scale, `${t.name} width`).toBeGreaterThanOrEqual(44 - 0.5);
      expect(t.hit.h * scale, `${t.name} height`).toBeGreaterThanOrEqual(44 - 0.5);
    }
  });

  test("a tap 4 design px inside the edge of every control's hit area activates that control", async ({ page }) => {
    await boot(page);
    await openSettings(page);
    const all = await targets(page);
    expect(all.length).toBeGreaterThanOrEqual(14);
    await recordActivations(page);

    for (const t of all) {
      // The top edge, over the drawn centre: outside the drawn rectangle whenever
      // the hit area grew vertically (all of them), and clear of every neighbour.
      const x = t.rect.x + t.rect.w / 2;
      const y = t.hit.y + 4;
      expect(y, `${t.name} tap lies outside the drawn rectangle`).toBeLessThan(t.rect.y);
      await tap(page, x, y);
      expect((await fired(page)).at(-1), t.name).toBe(t.data);
    }

    // The outer edge of each arrow, sideways, past the drawn arrow.
    const prev = all.find((t) => t.name === "<")!;
    const next = all.find((t) => t.name === ">")!;
    await tap(page, prev.hit.x + 4, prev.rect.y + prev.rect.h / 2);
    expect((await fired(page)).at(-1)).toBe("display_prev");
    await tap(page, next.hit.x + next.hit.w - 4, next.rect.y + next.rect.h / 2);
    expect((await fired(page)).at(-1)).toBe("display_next");
  });

  test("a tap either side of the line between two neighbours hits the intended one", async ({ page }) => {
    await boot(page);
    await openSettings(page);
    const all = await targets(page);
    await recordActivations(page);

    const rows = [
      all.filter((t) => t.data.startsWith("diff:")),
      all.filter((t) => t.data.startsWith("fx:")),
      all.filter((t) => ["display_prev", "display_next"].includes(t.data) && t.name !== "WINDOWED"),
    ];
    for (const row of rows.slice(0, 2)) {
      for (let i = 1; i < row.length; i++) {
        const edge = row[i]!.hit.x;
        expect(row[i - 1]!.hit.x + row[i - 1]!.hit.w).toBe(edge);
        const y = row[i]!.rect.y + row[i]!.rect.h / 2;
        await tap(page, edge - 3, y);
        expect((await fired(page)).at(-1)).toBe(row[i - 1]!.data);
        await tap(page, edge + 3, y);
        expect((await fired(page)).at(-1)).toBe(row[i]!.data);
      }
    }
    // The arrows and the value between them.
    const value = all.find((t) => t.name === "WINDOWED" || t.name === "FULLSCREEN")!;
    const prev = rows[2]![0]!;
    const next = rows[2]![1]!;
    const y = value.rect.y + value.rect.h / 2;
    await tap(page, prev.hit.x + prev.hit.w - 3, y);
    expect((await fired(page)).at(-1)).toBe("display_prev");
    await tap(page, value.hit.x + 3, y);
    expect((await fired(page)).at(-1)).toBe("display_next"); // the value button cycles too
    await tap(page, next.hit.x + 3, y);
    expect((await fired(page)).at(-1)).toBe("display_next");
  });

  test("tapping near the edge of a chip really changes the difficulty", async ({ page }) => {
    await boot(page);
    await openSettings(page);
    const chips = (await targets(page)).filter((t) => t.data.startsWith("diff:"));
    const last = chips.at(-1)!;
    await tap(page, last.rect.x + last.rect.w / 2, last.hit.y + 4);
    expect(await page.evaluate(() => (window as AnyWin).game.difficulty)).toBe(last.data.slice(5));
    const first = chips[0]!;
    await tap(page, first.rect.x + first.rect.w / 2, first.hit.y + first.hit.h - 4);
    expect(await page.evaluate(() => (window as AnyWin).game.difficulty)).toBe(first.data.slice(5));
  });

  test("the drawn buttons keep their size", async ({ page }) => {
    await boot(page);
    await openSettings(page);
    const sizes = Object.fromEntries((await targets(page)).map((t) => [t.data + t.name, [t.rect.w, t.rect.h]]));
    expect(sizes["display_prev<"]).toEqual([44, 44]);
    expect(sizes["display_next>"]).toEqual([44, 44]);
    const chip = (await targets(page)).find((t) => t.data.startsWith("diff:"))!;
    expect([chip.rect.w, chip.rect.h]).toEqual([182, 50]);
  });
});

// ---------------------------------------------------------------------------
// MOTION off: panels open in place
// ---------------------------------------------------------------------------

/** How far each entrance is from its resting place, in design px, right after the scene opens. */
async function displacement(page: Page, scene: "menu" | "mode" | "levels"): Promise<number> {
  await page.evaluate((key) => (window as AnyWin).game.switchScene(key), scene);
  // Minified class names: recognise each scene by a field only it has.
  await page.waitForFunction((key) => {
    const s = (window as AnyWin).game.scene;
    if (key === "menu") return s?.baseX !== undefined;
    if (key === "mode") return s?.tiles !== undefined;
    return s?.introScale !== undefined;
  }, scene);
  await frames(page, 2);
  return page.evaluate((key) => {
    const s = (window as AnyWin).game.scene;
    if (key === "menu") {
      // The title column flies in from the sides; the stats panel slides in from the left.
      const w = 300;
      return Math.max(...s.buttons.map((b: any, i: number) => Math.abs(b.rect.x + w / 2 - s.baseX[i])));
    }
    const cards = [...s.cards, ...(s.tiles ?? [])];
    return Math.max(...cards.map((c: any) => Math.abs(c.button.rect.y - c.home.y)));
  }, scene);
}

test.describe("MOTION on: the entrances are unchanged", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  for (const scene of ["menu", "mode", "levels"] as const) {
    test(`${scene}: panels still travel in`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await boot(page);
      expect(await displacement(page, scene)).toBeGreaterThan(5);
    });
  }
});

test.describe("MOTION off (prefers-reduced-motion): panels appear in place", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  for (const scene of ["menu", "mode", "levels"] as const) {
    test(`${scene}: no slide or rise`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await boot(page);
      expect(await page.evaluate(() => (window as AnyWin).game.motionEnabled)).toBe(false);
      expect(await displacement(page, scene)).toBe(0);
    });
  }

  test("the pause overlay still keeps its behaviour: no rise either", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await boot(page);
    await page.evaluate(() => (window as AnyWin).game.switchScene("game", { level: 0 }));
    await page.waitForFunction(() => (window as AnyWin).game.scene.world !== undefined);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => (window as AnyWin).game.stackDepth === 2);
    await frames(page, 2);
    const off = await page.evaluate(() => {
      const s = (window as AnyWin).game.scene;
      return s.buttons.map((b: any, i: number) => b.rect.y - (s.baseY[i] - b.rect.h / 2));
    });
    expect(off.every((v: number) => v === 0)).toBe(true);
  });
});
