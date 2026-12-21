/**
 * PORT-64 / FR-21: the PORTFOLIO and CODE cross-links, in a real browser against
 * the production build.
 *
 * The pills are drawn on the canvas, so the tests read the geometry from the
 * scene (`game.scene.links`) and click where it says. The tests that really
 * leave the game use the bare Playwright `test`: following the link is a request
 * to another host, which the shared guards (rightly) call a third-party
 * request. There the two hosts are answered by a stub instead, so nothing leaves
 * the machine, and console errors are still checked by hand.
 */

import { test as bare, type BrowserContext, type Page } from "@playwright/test";
import { expect, test } from "./guards";

/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyWin = Window & { game?: any; sound?: any };

const PORTFOLIO = "https://tamer196.github.io/";
const CODE = "https://github.com/tamer196/SnakeGame";
const BOOT_TIMEOUT = 100_000;

async function boot(page: Page): Promise<void> {
  await page.goto("./");
  await page.waitForFunction(() => (window as AnyWin).game?.running === true, undefined, {
    timeout: BOOT_TIMEOUT,
  });
  // The pills appear once the button stack has flown in.
  await page.waitForFunction(() => (window as AnyWin).game.scene.links?.root.visible === true);
}

async function startRound(page: Page): Promise<void> {
  await page.evaluate(() => (window as AnyWin).game.switchScene("game", { level: 0 }));
  await page.waitForFunction(() => (window as AnyWin).game.scene.world !== undefined);
  // Let the ready countdown finish so a round is really running.
  await page.evaluate(() => {
    (window as AnyWin).game.scene.world.readyTimer = 0;
  });
}

async function frames(page: Page, n: number): Promise<void> {
  const start = await page.evaluate(() => (window as AnyWin).game.frame);
  await page.waitForFunction((target) => (window as AnyWin).game.frame >= target, start + n);
}

async function pause(page: Page): Promise<void> {
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => (window as AnyWin).game.stackDepth === 2);
  // The panel has slid in once its intro is done; only then do the pills stand still.
  await page.waitForFunction(() => (window as AnyWin).game.scene.intro >= 1);
  await frames(page, 2);
}

/** Screen point (CSS px) of a pill; `dy` shifts it by design px, to aim at the hit area. */
function pillPoint(page: Page, index: number, dy = 0) {
  return page.evaluate(
    ([i, off]) => {
      const g = (window as AnyWin).game;
      const r = g.scene.links.buttons[i as number].rect;
      return g.viewport.toScreen(r.x + r.w / 2, r.y + r.h / 2 + (off as number));
    },
    [index, dy],
  );
}

/** Answer both hosts locally and fail on anything else that leaves the machine. */
async function stubExternalHosts(context: BrowserContext): Promise<string[]> {
  const requested: string[] = [];
  await context.route(/^https:\/\/(tamer196\.github\.io|github\.com)\//, (route) => {
    requested.push(route.request().url());
    return route.fulfill({ status: 200, contentType: "text/html", body: "<title>stub</title>" });
  });
  return requested;
}

function collectErrors(page: Page): string[] {
  const problems: string[] = [];
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(String(e)));
  return problems;
}

// ---------------------------------------------------------------------------
// title screen
// ---------------------------------------------------------------------------

test("title: PORTFOLIO and CODE sit bottom-right above the version, with a hit area of 82+ design px", async ({
  page,
}) => {
  await boot(page);
  const geo = await page.evaluate(() => {
    const g = (window as AnyWin).game;
    return g.scene.links.buttons.map((b: any) => ({
      label: b.getLabel(),
      rect: { ...b.rect },
      hit: { ...b.state.hitRect },
      data: b.data,
    }));
  });
  expect(geo.map((p: any) => p.label)).toEqual(["← PORTFOLIO", "</> CODE"]);
  for (const p of geo) {
    expect(p.rect.h).toBe(48);
    expect(p.hit.h).toBeGreaterThanOrEqual(82);
    expect(p.hit.w).toBeGreaterThanOrEqual(82);
    expect(p.rect.x + p.rect.w).toBeLessThanOrEqual(1280 - 20); // inside the right margin
    expect(p.hit.y + p.hit.h).toBeLessThanOrEqual(720 - 26); // above the version line
  }
  // Right of the stats panel and clear of the button column.
  expect(geo[0].rect.x).toBeGreaterThan(900);
  // The two hit areas do not overlap.
  expect(geo[0].hit.x + geo[0].hit.w).toBeLessThanOrEqual(geo[1].hit.x);
});

test("title: a real <a> for each link is in the DOM, hidden, same tab", async ({ page }) => {
  await boot(page);
  const links = page.locator("nav#xlinks a");
  await expect(links).toHaveCount(2);
  await expect(links.nth(0)).toHaveAttribute("href", PORTFOLIO);
  await expect(links.nth(1)).toHaveAttribute("href", CODE);
  for (const i of [0, 1]) {
    await expect(links.nth(i)).not.toHaveAttribute("target", /.+/);
    await expect(links.nth(i)).toHaveAccessibleName(i === 0 ? "Portfolio" : "Code");
  }
  // Visually hidden: the <nav> is a 1 px, clipped box, so the links' text overflows it
  // unseen and there is nothing for a pointer to land on.
  const box = await page.locator("nav#xlinks").boundingBox();
  expect(box === null || (box.width <= 1 && box.height <= 1)).toBe(true);
  expect(await page.locator("nav#xlinks").evaluate((el) => getComputedStyle(el).clipPath)).not.toBe("none");
});

test("title: Tab and the arrows reach both links, each announced as a link", async ({ page }) => {
  await boot(page);
  const live = page.locator("#a11y-live");
  const count = await page.evaluate(() => (window as AnyWin).game.scene.focusables().length);

  await page.keyboard.press("Tab"); // reveals the ring on PLAY
  await page.keyboard.press("Shift+Tab"); // wraps to the last item: CODE
  await expect(live).toHaveText(`Code, link, ${count} of ${count}`);
  await page.keyboard.press("Shift+Tab");
  await expect(live).toHaveText(`Portfolio, link, ${count - 1} of ${count}`);
  await page.keyboard.press("ArrowRight");
  await expect(live).toHaveText(`Code, link, ${count} of ${count}`);
  await page.keyboard.press("Tab"); // and forward again: back to PLAY
  await expect(live).toHaveText(/^(Play|Continue), button, 1 of \d+$/);
});

bare("title: clicking PORTFOLIO opens the portfolio in the same tab", async ({ page, context }) => {
  const problems = collectErrors(page);
  await stubExternalHosts(context);
  await boot(page);
  const p = await pillPoint(page, 0);
  await page.mouse.move(p.x, p.y);
  await page.mouse.click(p.x, p.y);
  await page.waitForURL(PORTFOLIO);
  expect(context.pages()).toHaveLength(1); // no new tab
  expect(problems).toEqual([]);
});

bare("title: Enter on the focused CODE link opens the repository in the same tab", async ({ page, context }) => {
  const problems = collectErrors(page);
  await stubExternalHosts(context);
  await boot(page);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab"); // CODE
  await frames(page, 2);
  await page.keyboard.press("Enter");
  await page.waitForURL(CODE);
  expect(context.pages()).toHaveLength(1);
  expect(problems).toEqual([]);
});

bare.describe("title on a phone", () => {
  bare.use({ viewport: { width: 852, height: 393 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });

  bare("a tap just above the drawn pill still lands (44 CSS px hit area)", async ({ page, context }) => {
    await stubExternalHosts(context);
    await boot(page);
    // 14 design px above the centre of a 48 px pill: outside the drawn pill, inside the hit area.
    const p = await pillPoint(page, 1, -(24 + 10));
    await page.touchscreen.tap(p.x, p.y);
    await page.waitForURL(CODE);
  });
});

// ---------------------------------------------------------------------------
// pause overlay
// ---------------------------------------------------------------------------

test("pause: the caption, the pills with the new-tab arrow, and anchors that open a new tab", async ({ page }) => {
  await boot(page);
  await startRound(page);
  await pause(page);

  const labels = await page.evaluate(() =>
    (window as AnyWin).game.scene.links.buttons.map((b: any) => b.getLabel()),
  );
  expect(labels).toEqual(["← PORTFOLIO ↗", "</> CODE ↗"]);
  expect(await page.evaluate(() => (window as AnyWin).game.scene.linksCaption.text)).toBe(
    "OPENS IN A NEW TAB",
  );

  const links = page.locator("nav#xlinks a");
  await expect(links).toHaveCount(2);
  for (const i of [0, 1]) {
    await expect(links.nth(i)).toHaveAttribute("target", "_blank");
    await expect(links.nth(i)).toHaveAttribute("rel", /noopener/);
  }
  await expect(links.nth(0)).toHaveAccessibleName("Portfolio (opens in a new tab)");

  // Keyboard: the pills follow the six buttons in the focus order.
  const live = page.locator("#a11y-live");
  await page.keyboard.press("Shift+Tab"); // reveals the ring on RESUME
  await page.keyboard.press("Shift+Tab"); // wraps to CODE
  await expect(live).toHaveText("Code (opens in a new tab), link, 8 of 8");
});

bare("pause: PORTFOLIO opens a new tab with noopener, and the round is still paused", async ({ page, context }) => {
  const problems = collectErrors(page);
  const requested = await stubExternalHosts(context);
  await boot(page);
  await startRound(page);
  await pause(page);
  const before = await page.evaluate(() => {
    const g = (window as AnyWin).game;
    const head = g.stack[0].world.snake.headPos();
    return { x: head.x, y: head.y, depth: g.stackDepth };
  });

  const p = await pillPoint(page, 0);
  await page.mouse.move(p.x, p.y);
  const popupPromise = context.waitForEvent("page");
  await page.mouse.click(p.x, p.y);
  const popup = await popupPromise;
  await popup.waitForURL(PORTFOLIO);
  expect(await popup.evaluate(() => window.opener)).toBeNull(); // noopener

  // Back in the game tab: nothing moved and the overlay is still up.
  await page.bringToFront();
  await frames(page, 15);
  const after = await page.evaluate(() => {
    const g = (window as AnyWin).game;
    const head = g.stack[0].world.snake.headPos();
    return { x: head.x, y: head.y, depth: g.stackDepth };
  });
  expect(after).toEqual(before);
  expect(after.depth).toBe(2);
  expect(page.url()).toContain("/SnakeGame/"); // this tab did not navigate
  expect(requested).toEqual([PORTFOLIO]);
  expect(problems).toEqual([]);
});

bare("pause: CODE by keyboard opens a new tab too", async ({ page, context }) => {
  await stubExternalHosts(context);
  await boot(page);
  await startRound(page);
  await pause(page);
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Shift+Tab"); // CODE
  await frames(page, 2);
  const popupPromise = context.waitForEvent("page");
  await page.keyboard.press("Enter");
  const popup = await popupPromise;
  await popup.waitForURL(CODE);
  expect(await page.evaluate(() => (window as AnyWin).game.stackDepth)).toBe(2);
});

// ---------------------------------------------------------------------------
// nothing during play
// ---------------------------------------------------------------------------

test("during play there is no link in the DOM and none drawn; resuming takes them away again", async ({ page }) => {
  await boot(page);
  await expect(page.locator("nav#xlinks")).toHaveCount(1);

  await startRound(page);
  await frames(page, 5);
  await expect(page.locator("nav#xlinks")).toHaveCount(0);
  expect(await page.evaluate(() => (window as AnyWin).game.scene.links)).toBeUndefined();

  await pause(page);
  await expect(page.locator("nav#xlinks")).toHaveCount(1);
  await page.keyboard.press("Escape"); // resume
  await page.waitForFunction(() => (window as AnyWin).game.stackDepth === 1);
  await frames(page, 3);
  await expect(page.locator("nav#xlinks")).toHaveCount(0);
});

test("Settings opened from pause hides the links, and closing it brings them back", async ({ page }) => {
  await boot(page);
  await startRound(page);
  await pause(page);
  await page.keyboard.press("s");
  await page.waitForFunction(() => (window as AnyWin).game.stackDepth === 3);
  await expect(page.locator("nav#xlinks")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => (window as AnyWin).game.stackDepth === 2);
  await frames(page, 3);
  await expect(page.locator("nav#xlinks")).toHaveCount(1);
});
