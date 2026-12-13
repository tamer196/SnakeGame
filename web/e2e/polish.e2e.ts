/**
 * PORT-18 critical flows, in a real browser against the production build.
 *
 * The scenes draw to a canvas, so there is no DOM to query: the tests read the
 * state the game exposes on `window` (game, save, sound), the same hooks the
 * screenshot harness uses on a real device.
 */

// `test` from ./guards fails any test on console errors, third-party requests and CSP violations.
import { test as bare, type Page } from "@playwright/test";
import { expect, test } from "./guards";

// The game's internals are private in TypeScript but plain objects at runtime.
/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyWin = Window & { game?: any; sound?: any };

async function boot(page: Page): Promise<void> {
  await page.goto("./"); // relative to baseURL, i.e. the /SnakeGame/ sub-path
  await page.waitForFunction(() => (window as AnyWin).game?.running === true, undefined, {
    timeout: 45_000,
  });
}

/** Start a level directly: the menu path is covered by the keyboard test. */
async function startRound(page: Page, level = 0): Promise<void> {
  await page.evaluate((lv) => (window as AnyWin).game.switchScene("game", { level: lv }), level);
  await page.waitForFunction(() => (window as AnyWin).game.scene?.world !== undefined);
}

/** Wait for `n` more rendered frames: software WebGL makes wall-clock sleeps unreliable. */
async function frames(page: Page, n: number): Promise<void> {
  const start = await page.evaluate(() => (window as AnyWin).game.frame);
  await page.waitForFunction((target) => (window as AnyWin).game.frame >= target, start + n);
}

const stackDepth = (page: Page) => page.evaluate(() => (window as AnyWin).game.stackDepth);

test("boots to the title screen with no console errors and no failed requests", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(String(e)));
  page.on("requestfailed", (r) => problems.push(`request failed: ${r.url()}`));

  await boot(page);
  await expect(page.locator("#boot")).toHaveCount(0, { timeout: 5_000 });
  await expect(page.locator("canvas")).toHaveAttribute("role", "img");
  await expect(page.locator("canvas")).toHaveAttribute("aria-label", "Neon Serpent game");
  expect(problems).toEqual([]);
});

// Provokes console errors on purpose, so it runs without the guards.
bare("a bundle that fails to load shows TRY AGAIN, focused, and retrying recovers", async ({ page }) => {
  await page.route(/\/assets\/.*\.js$/, (route) => route.abort());
  await page.goto("./");

  const boot = page.locator("#boot");
  await expect(boot).toHaveClass(/is-failed/);
  await expect(boot).toContainText("THE GAME COULDN’T LOAD.");
  const retry = page.getByRole("button", { name: "TRY AGAIN" });
  await expect(retry).toBeVisible();
  await expect(retry).toBeFocused();

  await page.unroute(/\/assets\/.*\.js$/);
  await retry.click();
  await page.waitForFunction(() => (window as AnyWin).game?.running === true, undefined, {
    timeout: 45_000,
  });
});

test("the loading screen shows progress while the bundle is slow", async ({ page }) => {
  await page.route(/\/assets\/.*\.js$/, async (route) => {
    await new Promise((r) => setTimeout(r, 1_500));
    await route.continue();
  });
  await page.goto("./", { waitUntil: "commit" });
  const boot = page.locator("#boot");
  await expect(boot).toContainText("NEON SERPENT");
  await expect(boot).toContainText("LOADING");
  await expect(page.locator("#boot-status")).toHaveText("Loading");
  await page.waitForFunction(() => (window as AnyWin).game?.running === true, undefined, {
    timeout: 45_000,
  });
});

test.describe("touch play on a phone", () => {
  test.use({
    viewport: { width: 852, height: 393 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });

  test("dragging a finger steers; the page never scrolls, zooms or selects", async ({ page }) => {
    await boot(page);
    await startRound(page);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: string, x: number, y: number) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }],
      });

    await touch("touchStart", 300, 200);
    await touch("touchMove", 380, 200); // drag right
    await frames(page, 3);

    const state = await page.evaluate(() => {
      const g = (window as AnyWin).game;
      const head = g.scene.world.snake.headPos();
      return {
        kind: g.input.lastInput,
        scheme: g.input.scheme,
        target: g.input.getSteerTarget(head.x, head.y),
        head,
        coach: g.scene.coachPrimary.visible,
      };
    });
    expect(state.kind).toBe("touch");
    expect(state.coach).toBe(true); // "DRAG ANYWHERE TO STEER" on the first touch round
    expect(state.scheme).toBe("drag");
    expect(state.target).not.toBeNull();
    // Dragging right aims the snake to the right of its head.
    expect(state.target.x).toBeGreaterThan(state.head.x);

    await touch("touchMove", 380, 120); // and a vertical drag does not scroll the page
    await touch("touchEnd", 380, 120);

    const page_ = await page.evaluate(() => ({
      scrollY: window.scrollY,
      scale: window.visualViewport?.scale ?? 1,
      touchAction: getComputedStyle(document.body).touchAction,
      userSelect: getComputedStyle(document.body).userSelect,
      selection: String(window.getSelection()),
    }));
    expect(page_.scrollY).toBe(0);
    expect(page_.scale).toBe(1);
    expect(page_.touchAction).toBe("none");
    expect(page_.userSelect).toBe("none");
    expect(page_.selection).toBe("");
  });
});

test("the round pauses by itself when the tab is hidden, and resuming replays the countdown", async ({ page }) => {
  await boot(page);
  await startRound(page);
  expect(await stackDepth(page)).toBe(1);

  // Let the ready countdown finish so the resume countdown is observable.
  await page.evaluate(() => {
    (window as AnyWin).game.scene.world.readyTimer = 0;
  });

  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForFunction(() => (window as AnyWin).game.stackDepth === 2);

  // A second tab switch while paused must not queue another pause.
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { value: false, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });

  // Resuming is never automatic: the overlay stays until the player acts.
  await frames(page, 8);
  expect(await stackDepth(page)).toBe(2);

  await page.keyboard.press("Escape");
  await page.waitForFunction(() => (window as AnyWin).game.stackDepth === 1);
  // The first frame back replays the ready countdown (it was 0 before the pause).
  await page.waitForFunction(() => (window as AnyWin).game.scene.world.readyTimer > 0);
  await frames(page, 8);
  const state = await page.evaluate(() => {
    const g = (window as AnyWin).game;
    return { depth: g.stackDepth, ready: g.scene.world.readyTimer };
  });
  expect(state.depth).toBe(1); // not re-paused by the stale blur
  expect(state.ready).toBeGreaterThan(0);
});

test("M mutes during play, and the choice survives a reload", async ({ page }) => {
  await boot(page);
  await startRound(page);
  expect(await page.evaluate(() => (window as AnyWin).sound.muted)).toBe(false);

  await page.keyboard.press("m");
  await expect.poll(() => page.evaluate(() => (window as AnyWin).sound.muted)).toBe(true);
  // The HUD button has no visible text, so the toggle is announced.
  await expect(page.locator("#a11y-live")).toHaveText("SOUND: OFF");

  await page.reload();
  await page.waitForFunction(() => (window as AnyWin).game?.running === true, undefined, {
    timeout: 45_000,
  });
  expect(await page.evaluate(() => (window as AnyWin).sound.muted)).toBe(true);

  await startRound(page);
  await page.keyboard.press("m");
  await expect.poll(() => page.evaluate(() => (window as AnyWin).sound.muted)).toBe(false);
  await expect(page.locator("#a11y-live")).toHaveText("SOUND: ON");
});

test("the title menu works from the keyboard, and the ring hides when the mouse moves", async ({ page }) => {
  await boot(page);
  await frames(page, 10); // let the buttons fly in
  const focus = () =>
    page.evaluate(() => {
      const f = (window as AnyWin).game.scene.focus;
      return { index: f.index, visible: f.visible };
    });

  expect(await focus()).toEqual({ index: 0, visible: false });
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Tab");
  await frames(page, 2);
  expect(await focus()).toEqual({ index: 2, visible: true });
  expect(await page.evaluate(() => (window as AnyWin).game.input.lastInput)).toBe("keyboard");

  await page.keyboard.press("Shift+Tab");
  await frames(page, 2);
  expect((await focus()).index).toBe(1);

  await page.mouse.move(40, 40);
  await page.mouse.move(60, 60);
  await frames(page, 2);
  expect((await focus()).visible).toBe(false);
  expect(await page.evaluate(() => (window as AnyWin).game.input.lastInput)).toBe("mouse");

  // Enter on the focused item activates it: it leaves the title screen, whose
  // scene is the only one with a menu focus model.
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => (window as AnyWin).game.scene.focus === undefined);
});

test("Settings: the first Enter reveals the focus ring instead of changing the display mode", async ({ page }) => {
  await boot(page);
  await page.evaluate(() => (window as AnyWin).game.switchScene("settings"));
  await page.waitForFunction(() => (window as AnyWin).game.scene.focus !== undefined);
  await frames(page, 6);
  const before = await page.evaluate(() => (window as AnyWin).game.displayMode);

  await page.keyboard.press("Enter");
  await frames(page, 4);
  const after = await page.evaluate(() => {
    const g = (window as AnyWin).game;
    return { mode: g.displayMode, visible: g.scene.focus.visible, index: g.scene.focus.index };
  });
  expect(after.mode).toBe(before); // nothing was flipped blind
  expect(after.visible).toBe(true); // the ring now shows where focus is
  expect(after.index).toBe(0);
});

test("pause menu: focus starts on RESUME, Enter resumes, and the focused item is announced", async ({ page }) => {
  await boot(page);
  await startRound(page);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => (window as AnyWin).game.stackDepth === 2);

  await page.keyboard.press("ArrowDown");
  await expect(page.locator("#a11y-live")).toHaveText("Restart level, button, 2 of 6");
  await page.keyboard.press("ArrowUp");
  await expect(page.locator("#a11y-live")).toHaveText("Resume, button, 1 of 6");

  await page.keyboard.press("Enter");
  await page.waitForFunction(() => (window as AnyWin).game.stackDepth === 1);
});

test.describe("reduced motion", () => {
  test("MOTION, SHAKE and GRAIN start OFF when the OS asks for it", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await boot(page);
    expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(true);
    const s = await page.evaluate(() => {
      const g = (window as AnyWin).game;
      return { motion: g.motionEnabled, shake: g.post.fx.shakeEnabled, grain: g.post.fx.grainEnabled, bloom: g.post.fx.bloomEnabled };
    });
    expect(s).toEqual({ motion: false, shake: false, grain: false, bloom: true });
  });
});

test("without the OS setting every effect starts ON", async ({ page }) => {
  await boot(page);
  const s = await page.evaluate(() => {
    const g = (window as AnyWin).game;
    return { motion: g.motionEnabled, shake: g.post.fx.shakeEnabled, grain: g.post.fx.grainEnabled };
  });
  expect(s).toEqual({ motion: true, shake: true, grain: true });
});

// PORT-17: every world must start and render from the Pages sub-path (the guards fail the
// test on a console error, a CSP violation or a request outside the origin).
test("all 12 worlds start a round and render frames", async ({ page }) => {
  test.setTimeout(240_000);
  await boot(page);
  for (let level = 0; level < 12; level++) {
    await startRound(page, level);
    await frames(page, 5);
    expect(await page.evaluate(() => (window as AnyWin).game.scene.world !== undefined), `world ${level + 1}`).toBe(true);
  }
});
