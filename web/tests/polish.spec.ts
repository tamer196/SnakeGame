/**
 * PORT-18 web polish: the behaviour behind the touch, pause, sound, keyboard
 * and reduced-motion acceptance criteria.
 *
 * Everything here runs without a GPU or a DOM: the logic was kept out of the
 * Pixi scenes on purpose (hint copy, focus model, auto-pause trigger, save
 * defaults), so the scenes only wire it up.
 */

import { afterEach, describe, expect, it } from "vitest";

import { AutoPause, type DocumentLike, type WindowLike } from "../src/app/autoPause";
import * as C from "../src/core/config";
import { isMotionReduced, pulse, setMotionReduced } from "../src/core/mathx";
import { MOTION_EFFECTS, SaveData } from "../src/core/save";
import { GameplayWorld, READY_TIME } from "../src/game/GameplayWorld";
import { RecordingPresenter } from "../src/game/presenter";
import { MenuFocus } from "../src/ui/focus";
import { getLevel } from "../src/core/level";
import {
  AUTO_PAUSE_TOAST,
  levelBriefing,
  levelCta,
  modeFooter,
  settingsDisplayDesc,
  showsF11Hint,
  settingsPreviewHint,
  storyReveal,
  subtitleFor,
  COACH_PRIMARY,
  COACH_STEER_SECONDS,
  coachAlpha,
  COACH_SECONDARY,
  FOOTER_HINT,
  pauseHints,
  type InputKind,
} from "../src/ui/hints";
import { ButtonState } from "../src/ui/Button";
import {
  MIN_TOUCH_DESIGN_PX,
  PAUSE_HIT,
  PAUSE_RECT,
  SOUND_HIT,
  SOUND_RECT,
} from "../src/ui/hud/hitAreas";
import { announce, focusMessage, resetAnnounce, soundMessage } from "../src/ui/announce";
import type { UiKeyEvent } from "../src/app/Game";

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string): string | null {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.map.set(k, String(v));
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
}

const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");

function installStorage(store: MemoryStorage): void {
  Object.defineProperty(globalThis, "localStorage", { value: store, configurable: true });
}

function restoreStorage(): void {
  if (originalStorage === undefined) Reflect.deleteProperty(globalThis, "localStorage");
  else Object.defineProperty(globalThis, "localStorage", originalStorage);
}

const key = (k: string, repeat = false): UiKeyEvent => ({ type: "down", key: k, repeat });

/** A fake document + window that can fire the two events auto-pause listens to. */
function fakeEnv() {
  const docListeners = new Set<() => void>();
  const winListeners = new Set<() => void>();
  const doc: DocumentLike & { hidden: boolean } = {
    hidden: false,
    addEventListener: (_t, fn) => void docListeners.add(fn),
    removeEventListener: (_t, fn) => void docListeners.delete(fn),
  };
  const win: WindowLike = {
    addEventListener: (_t, fn) => void winListeners.add(fn),
    removeEventListener: (_t, fn) => void winListeners.delete(fn),
  };
  return {
    doc,
    win,
    hideTab: () => {
      doc.hidden = true;
      docListeners.forEach((f) => f());
    },
    showTab: () => {
      doc.hidden = false;
      docListeners.forEach((f) => f());
    },
    blur: () => winListeners.forEach((f) => f()),
    listenerCount: () => docListeners.size + winListeners.size,
  };
}

// ---------------------------------------------------------------------------
// touch play: the hints talk about touch, not the mouse
// ---------------------------------------------------------------------------

describe("hints follow the last input", () => {
  const kinds: InputKind[] = ["mouse", "touch", "keyboard"];

  it("uses the UX spec copy for each input", () => {
    expect(FOOTER_HINT.mouse).toBe("MOUSE STEERS  ·  RIGHT-CLICK BOOSTS  ·  ENTER PLAYS");
    expect(FOOTER_HINT.touch).toBe("DRAG TO STEER  ·  TAP WITH A SECOND FINGER TO BOOST");
    expect(FOOTER_HINT.keyboard).toBe("ARROWS CHOOSE  ·  ENTER SELECTS  ·  ESC BACK");
    expect(COACH_PRIMARY).toBe("DRAG ANYWHERE TO STEER");
    expect(COACH_SECONDARY).toBe("Tap with a second finger to boost");
    expect(AUTO_PAUSE_TOAST).toBe("PAUSED  ·  TAB WAS HIDDEN");
  });

  it("fades the first-touch coach line out over the last second of 3 s of steering", () => {
    expect(COACH_STEER_SECONDS).toBe(3);
    expect(coachAlpha(0)).toBe(1);
    expect(coachAlpha(1.9)).toBe(1); // fully visible while the player is just starting
    expect(coachAlpha(2.5)).toBeCloseTo(0.5, 5);
    expect(coachAlpha(3)).toBe(0);
    expect(coachAlpha(10)).toBe(0);
  });

  it("never mentions the mouse in the touch hints", () => {
    const touch = [FOOTER_HINT.touch, ...pauseHints("touch")].join(" ").toLowerCase();
    expect(touch).not.toContain("mouse");
    expect(touch).not.toContain("click");
  });

  it("gives the pause overlay three lines for every input", () => {
    for (const kind of kinds) expect(pauseHints(kind)).toHaveLength(3);
  });

  it("keeps the Esc / P / M resume line for mouse and keyboard players", () => {
    for (const kind of ["mouse", "keyboard"] as const) {
      expect(pauseHints(kind)[2]).toBe("ESC OR P RESUMES  ·  M TOGGLES SOUND");
    }
  });

  it("tells a touch player to tap, with no Esc, P or M wording", () => {
    const line = pauseHints("touch")[2];
    expect(line).toBe("TAP RESUME TO KEEP PLAYING  ·  TAP SOUND TO MUTE");
    const words = line.toUpperCase().split(/[^A-Z0-9]+/);
    for (const w of ["ESC", "P", "M"]) expect(words).not.toContain(w);
    expect(line).not.toMatch(/key/i);
  });
});

// ---------------------------------------------------------------------------
// pause on tab switch
// ---------------------------------------------------------------------------

describe("AutoPause: pause when the tab is hidden or the window blurs", () => {
  it("requests a pause once when the tab is hidden", () => {
    const env = fakeEnv();
    const ap = new AutoPause(env.doc, env.win);
    ap.arm();
    env.hideTab();
    expect(ap.consume()).toBe(true);
    // Reading it clears it: one tab switch is one pause.
    expect(ap.consume()).toBe(false);
  });

  it("requests a pause when the window loses focus", () => {
    const env = fakeEnv();
    const ap = new AutoPause(env.doc, env.win);
    ap.arm();
    env.blur();
    expect(ap.consume()).toBe(true);
  });

  it("does not pause when the tab comes back into view", () => {
    const env = fakeEnv();
    const ap = new AutoPause(env.doc, env.win);
    ap.arm();
    env.showTab();
    expect(ap.consume()).toBe(false);
  });

  it("ignores events while an overlay is up or the round is over", () => {
    const env = fakeEnv();
    let active = true;
    const ap = new AutoPause(env.doc, env.win, () => active);
    ap.arm();
    active = false; // the pause overlay is on top
    env.hideTab();
    env.blur();
    active = true; // ...and the player resumes
    // Nothing queued up behind the overlay: resuming must not re-pause.
    expect(ap.consume()).toBe(false);
  });

  it("stops listening once disarmed, and drops a pending request", () => {
    const env = fakeEnv();
    const ap = new AutoPause(env.doc, env.win);
    ap.arm();
    expect(env.listenerCount()).toBe(2);
    env.blur();
    ap.disarm();
    expect(env.listenerCount()).toBe(0);
    expect(ap.consume()).toBe(false);
    env.blur();
    expect(ap.consume()).toBe(false);
  });

  it("arming twice does not double the listeners (scenes are re-entered)", () => {
    const env = fakeEnv();
    const ap = new AutoPause(env.doc, env.win);
    ap.arm();
    ap.arm();
    expect(env.listenerCount()).toBe(2);
  });

  it("forgets a stale request when re-armed for a new round", () => {
    const env = fakeEnv();
    const ap = new AutoPause(env.doc, env.win);
    ap.arm();
    env.blur();
    ap.arm();
    expect(ap.consume()).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// PORT-59: no screen a touch player can reach names the mouse or a click
// ---------------------------------------------------------------------------

describe("copy on Level Select, Mode Select, Story, Settings and the title", () => {
  const NAMES_A_MOUSE = /mouse|click|hover|\besc\b|right-click/i;
  const NAMES_A_CLICK = /mouse|click|hover/i;

  const screens = (kind: InputKind): Record<string, string> => ({
    "level select CTA": levelCta(kind),
    "mode select footer": modeFooter(kind),
    "story reveal": storyReveal(kind),
    "settings preview": settingsPreviewHint(kind),
    "title tagline": subtitleFor(kind, "a mouse-driven arcade odyssey"),
  });

  it("says tap, never click, mouse, hover or Esc, on touch", () => {
    for (const [name, text] of Object.entries(screens("touch"))) {
      expect(text, name).not.toMatch(NAMES_A_MOUSE);
    }
    expect(levelCta("touch")).toBe("TAP THE CARD TO PLAY");
    expect(modeFooter("touch")).toBe("TAP A CARD TO PLAY  ·  TAP A DIFFICULTY TO CHANGE IT");
    expect(storyReveal("touch")).toBe("TAP TO REVEAL");
    expect(subtitleFor("touch", "a mouse-driven arcade odyssey")).toBe("a touch-driven arcade odyssey");
  });

  it("names keys, not the mouse, for the keyboard", () => {
    // The title tagline is the desktop brand line, not instruction, so it stays.
    const { "title tagline": _tagline, ...instructions } = screens("keyboard");
    for (const [name, text] of Object.entries(instructions)) {
      expect(text, name).not.toMatch(NAMES_A_CLICK);
    }
    // The hidden Free Play shortcut is now written on screen.
    expect(modeFooter("keyboard")).toContain("F FREE PLAY");
  });

  it("describes the real Mode Select keys for the keyboard", () => {
    const line = modeFooter("keyboard");
    expect(line).toBe(
      "TAB/UP/DOWN MOVE  ·  LEFT/RIGHT DIFFICULTY  ·  ENTER ACTS  ·  F FREE PLAY",
    );
    // Left/Right step the difficulty; the old "ARROWS CHANGE DIFFICULTY" also
    // claimed Up/Down did, which move focus instead.
    expect(line).not.toContain("ARROWS");
    // Fits beside the BACK button: no longer than the longest existing line.
    expect(line.length).toBeLessThanOrEqual(modeFooter("mouse").length);
  });

  it("hides Settings' F11 hint from a touch player only", () => {
    expect(showsF11Hint("touch")).toBe(false);
    expect(settingsDisplayDesc("touch")).not.toMatch(/f11/i);
    for (const kind of ["mouse", "keyboard"] as const) {
      expect(showsF11Hint(kind)).toBe(true);
      expect(settingsDisplayDesc(kind)).toContain("F11 toggles fullscreen");
    }
  });

  it("keeps the original desktop wording for the mouse", () => {
    expect(levelCta("mouse")).toBe("CLICK THE CARD TO PLAY");
    expect(modeFooter("mouse")).toBe(
      "CLICK A CARD TO PLAY  -  CLICK A DIFFICULTY TO CHANGE IT  -  ESC GOES BACK",
    );
    expect(storyReveal("mouse")).toBe("CLICK TO REVEAL");
    expect(subtitleFor("mouse", "a mouse-driven arcade odyssey")).toBe("a mouse-driven arcade odyssey");
  });

  it("every level's briefing is touch-safe on a phone or tablet, and unchanged for a mouse", () => {
    for (let i = 0; i < 12; i++) {
      const level = getLevel(i);
      for (const scheme of ["drag", "offset"]) {
        expect(levelBriefing(level, scheme), `level ${i + 1} on ${scheme}`).not.toMatch(
          /mouse|click/i,
        );
      }
      expect(levelBriefing(level, "mouse")).toBe(level.hint);
    }
  });
});

// ---------------------------------------------------------------------------
// the countdown replayed after an automatic pause
// ---------------------------------------------------------------------------

/** The opening countdown, rounded up, in seconds. */
const READY_SECONDS = Math.ceil(READY_TIME);

describe("GameplayWorld: the resume countdown holds the world still", () => {
  const POINTER = { x: 640, y: 392, boost: false };
  const FRAME = 1 / 60;

  function makeWorld(levelIndex: number) {
    const world = new GameplayWorld({
      save: new SaveData("polish-resume"),
      presenter: new RecordingPresenter(),
      seed: 0x1234,
    });
    world.enter({ levelIndex, difficulty: "normal", mode: C.MODE_FREE });
    return world;
  }

  /** Every numeric field of every obstacle: if anything moves or animates, this changes. */
  function hazards(world: GameplayWorld): string {
    return JSON.stringify(
      [...world.obstacles].map((ob) =>
        Object.entries(ob as unknown as Record<string, unknown>)
          .filter(([, v]) => typeof v === "number")
          .map(([k, v]) => [k, v]),
      ),
    );
  }

  function run(world: GameplayWorld, seconds: number): void {
    for (let i = 0; i < Math.round(seconds / FRAME); i++) world.update(FRAME, POINTER);
  }

  /** A level whose hazards visibly move during the ordinary opening countdown. */
  function levelWithMovingHazards(): number {
    for (let i = 0; i < 12; i++) {
      const w = makeWorld(i);
      const before = hazards(w);
      run(w, 1);
      if (hazards(w) !== before) return i;
    }
    throw new Error("no level has moving hazards");
  }

  it("keeps the opening countdown's hazards live, as before", () => {
    const level = levelWithMovingHazards();
    const w = makeWorld(level);
    const before = hazards(w);
    run(w, 1);
    expect(w.resumeHold).toBe(false);
    expect(hazards(w)).not.toBe(before);
  });

  it("freezes hazards, food and both clocks while the replayed countdown runs", () => {
    const level = levelWithMovingHazards();
    const w = makeWorld(level);
    run(w, READY_SECONDS + 0.5); // into the live round
    expect(w.readyTimer).toBe(0);

    w.beginResumeCountdown();
    expect(w.resumeHold).toBe(true);
    expect(w.readyTimer).toBeCloseTo(3, 6);

    const frozen = { hazards: hazards(w), clock: w.clockT, hazardT: w.hazardT };
    run(w, 2.5); // most of the countdown
    expect(w.readyTimer).toBeGreaterThan(0);
    expect(hazards(w)).toBe(frozen.hazards); // nothing can sweep onto the frozen snake
    expect(w.clockT).toBe(frozen.clock);
    expect(w.hazardT).toBe(frozen.hazardT);
  });

  it("lets the world run again once the countdown is over", () => {
    const level = levelWithMovingHazards();
    const w = makeWorld(level);
    run(w, READY_SECONDS + 0.5);
    w.beginResumeCountdown();
    run(w, 3.2); // past the end of the countdown
    expect(w.readyTimer).toBe(0);
    expect(w.resumeHold).toBe(false);
    expect(w.goTimer).toBeGreaterThan(0);

    const before = hazards(w);
    const clock = w.clockT;
    run(w, 0.5);
    expect(hazards(w)).not.toBe(before);
    expect(w.clockT).toBeGreaterThan(clock);
  });

  it("does not let the countdown expire the combo window", () => {
    const w = makeWorld(0);
    run(w, READY_SECONDS + 0.5);
    w.combo = 3;
    w.lastPickupT = w.clockT - 0.05;

    w.beginResumeCountdown();
    run(w, 3.2); // longer than any combo window
    run(w, 0.1); // one live step: the combo check runs again
    expect(w.combo).toBe(3);
  });

  it("is a no-op once the run is over", () => {
    const w = makeWorld(0);
    w.finished = true;
    w.beginResumeCountdown();
    expect(w.resumeHold).toBe(false);
    expect(w.readyTimer).toBe(READY_TIME);
  });

  it("a fresh level starts without the hold", () => {
    const w = makeWorld(0);
    run(w, READY_SECONDS + 0.5);
    w.beginResumeCountdown();
    w.enter({ levelIndex: 1, difficulty: "normal", mode: C.MODE_FREE });
    expect(w.resumeHold).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// keyboard: every menu operable, with a visible focus that hides for the pointer
// ---------------------------------------------------------------------------

describe("MenuFocus: keyboard navigation", () => {
  it("starts on the primary action with the ring hidden", () => {
    const f = new MenuFocus();
    f.reset(0);
    expect(f.index).toBe(0);
    expect(f.visible).toBe(false);
  });

  it("the first key press only reveals the ring on the primary item", () => {
    const f = new MenuFocus();
    f.reset(0);
    f.handle(key("ArrowDown"), 4);
    expect(f.visible).toBe(true);
    expect(f.index).toBe(0); // PLAY / RESUME are shown before focus leaves them
    expect(f.consumeMoved()).toBe(true); // ...and announced
  });

  it("then moves with arrows and Tab, wrapping at both ends", () => {
    const f = new MenuFocus();
    f.reset(0);
    f.handle(key("ArrowDown"), 4); // reveal
    f.handle(key("ArrowDown"), 4);
    expect(f.index).toBe(1);
    f.handle(key("Tab"), 4);
    expect(f.index).toBe(2);
    f.handle(key("Tab"), 4, true); // Shift+Tab
    expect(f.index).toBe(1);
    f.handle(key("ArrowUp"), 4);
    f.handle(key("ArrowUp"), 4);
    expect(f.index).toBe(3); // wrapped from 0 to the last
    f.handle(key("ArrowDown"), 4);
    expect(f.index).toBe(0); // and back round
  });

  it("reads Shift from the key event, so a Shift+Tab inside one frame still goes back", () => {
    const f = new MenuFocus();
    f.reset(2);
    f.show();
    f.handle({ type: "down", key: "Tab", repeat: false, shift: true }, 4);
    expect(f.index).toBe(1);
  });

  it("activates on Enter and on Space, without moving", () => {
    const f = new MenuFocus();
    f.reset(2);
    expect(f.handle(key("Enter"), 4)).toBe("activate");
    expect(f.handle(key(" "), 4)).toBe("activate");
    expect(f.index).toBe(2);
  });

  it("ignores key repeats and other keys", () => {
    const f = new MenuFocus();
    f.reset(0);
    expect(f.handle(key("ArrowDown", true), 4)).toBeNull();
    expect(f.index).toBe(0);
    expect(f.handle(key("x"), 4)).toBeNull();
    expect(f.visible).toBe(false);
  });

  it("hides the ring when the pointer moves, so there are never two highlights", () => {
    const f = new MenuFocus();
    f.reset(0);
    f.handle(key("ArrowDown"), 3); // reveal
    f.handle(key("ArrowDown"), 3);
    expect(f.visible).toBe(true);
    expect(f.index).toBe(1);
    f.pointerMoved();
    expect(f.visible).toBe(false);
    // Focus goes home, so a later blind Enter can only mean the primary action.
    expect(f.index).toBe(0);
  });

  it("can leave Left and Right to the scene (Settings steps the display mode)", () => {
    const f = new MenuFocus();
    f.reset(1);
    f.handle(key("ArrowLeft"), 4, false, false);
    f.handle(key("ArrowRight"), 4, false, false);
    expect(f.index).toBe(1);
    expect(f.visible).toBe(false);
  });

  it("clamps when the list shrinks, e.g. the reset confirmation swaps buttons", () => {
    const f = new MenuFocus();
    f.reset(9);
    f.clamp(3);
    expect(f.index).toBe(2);
    f.clamp(0);
    expect(f.index).toBe(0);
  });

  it("reports a keyboard move exactly once, for the screen-reader announcement", () => {
    const f = new MenuFocus();
    f.reset(0);
    f.handle(key("ArrowDown"), 3);
    expect(f.consumeMoved()).toBe(true);
    expect(f.consumeMoved()).toBe(false);
    f.handle(key("Enter"), 3);
    expect(f.consumeMoved()).toBe(false);
  });

  it("words the announcement like the spec: name, role, position", () => {
    expect(focusMessage("PLAY", 0, 4)).toBe("Play, button, 1 of 4");
    expect(focusMessage("SOUND:  OFF", 2, 6)).toBe("Sound: off, button, 3 of 6");
  });
});

// ---------------------------------------------------------------------------
// sound toggle feedback for screen readers
// ---------------------------------------------------------------------------

describe("announce: the mute toggle during play", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "document");

  afterEach(() => {
    resetAnnounce();
    if (original === undefined) Reflect.deleteProperty(globalThis, "document");
    else Object.defineProperty(globalThis, "document", original);
  });

  /** A document with just the live region the game writes to. */
  function installLiveRegion(): { textContent: string } {
    const region = { textContent: "" };
    Object.defineProperty(globalThis, "document", {
      value: { getElementById: (id: string) => (id === "a11y-live" ? region : null) },
      configurable: true,
    });
    return region;
  }

  it("uses the spec text for both states", () => {
    expect(soundMessage(true)).toBe("SOUND: OFF");
    expect(soundMessage(false)).toBe("SOUND: ON");
  });

  it("updates the live region on every toggle, off then on then off", () => {
    const region = installLiveRegion();
    announce(soundMessage(true));
    expect(region.textContent).toBe("SOUND: OFF");
    announce(soundMessage(false));
    expect(region.textContent).toBe("SOUND: ON");
    announce(soundMessage(true));
    expect(region.textContent).toBe("SOUND: OFF");
  });

  it("is a harmless no-op without a live region (headless runs)", () => {
    expect(() => announce(soundMessage(true))).not.toThrow();
    Object.defineProperty(globalThis, "document", {
      value: { getElementById: () => null },
      configurable: true,
    });
    expect(() => announce(soundMessage(false))).not.toThrow();
  });
});

// ---------------------------------------------------------------------------
// touch targets
// ---------------------------------------------------------------------------

describe("Button hit areas: small touch targets can be larger than they look", () => {
  const drawn = { ...PAUSE_RECT };
  const hit = { ...PAUSE_HIT };

  it("answers a tap in the enlarged area but outside the drawn rect", () => {
    const b = new ButtonState({ ...drawn });
    b.hitRect = { ...hit };
    // 20 px above the drawn button, inside the hit area.
    expect(b.handlePointer({ type: "down", x: 920, y: 12, button: 0 })).toBe(false);
    expect(b.handlePointer({ type: "up", x: 920, y: 12, button: 0 })).toBe(true);
  });

  it("without a hit area, the same tap misses", () => {
    const b = new ButtonState({ ...drawn });
    b.handlePointer({ type: "down", x: 920, y: 12, button: 0 });
    expect(b.handlePointer({ type: "up", x: 920, y: 12, button: 0 })).toBe(false);
  });

  it("still ignores taps beyond the enlarged area", () => {
    const b = new ButtonState({ ...drawn });
    b.hitRect = { ...hit };
    b.handlePointer({ type: "down", x: 960, y: 40, button: 0 });
    expect(b.handlePointer({ type: "up", x: 960, y: 40, button: 0 })).toBe(false);
  });

  it("every HUD touch target is at least 82 design px wide (44 CSS px at the 0.54 phone scale) and as tall as the strip", () => {
    for (const area of [PAUSE_HIT, SOUND_HIT]) {
      expect(area.w).toBeGreaterThanOrEqual(MIN_TOUCH_DESIGN_PX);
      // The strip itself is 78 tall; the area never reaches the arena below it.
      expect(area.h).toBe(C.HUD_H);
      expect(area.y).toBe(0);
    }
    // The mute button is drawn at 44 design px, as the spec says.
    expect(SOUND_RECT.w).toBe(44);
    expect(SOUND_RECT.h).toBe(44);
  });

  it("the two HUD hit areas never overlap, so a tap is never ambiguous", () => {
    expect(PAUSE_HIT.x + PAUSE_HIT.w).toBeLessThanOrEqual(SOUND_HIT.x);
  });
});

// ---------------------------------------------------------------------------
// saved best scores and sound survive a reload
// ---------------------------------------------------------------------------

describe("persistence across a reload", () => {
  afterEach(() => restoreStorage());

  it("keeps the best score of each world, per difficulty", () => {
    installStorage(new MemoryStorage());
    const save = new SaveData("polish-best");
    save.record(0, 1200, 2, C.DIFF_NORMAL);
    save.record(3, 4400, 3, C.DIFF_NORMAL);
    save.record(3, 800, 1, C.DIFF_NORMAL); // a worse run must not overwrite
    expect(save.save()).toBe(true);

    const back = SaveData.load("polish-best");
    expect(back.bestFor(0, C.DIFF_NORMAL)).toBe(1200);
    expect(back.bestFor(3, C.DIFF_NORMAL)).toBe(4400);
    expect(back.bestFor(5, C.DIFF_NORMAL)).toBe(0); // no score yet: nothing to show
  });

  it("keeps the mute setting", () => {
    installStorage(new MemoryStorage());
    const save = new SaveData("polish-mute");
    save.setMuted(true);
    save.save();
    expect(SaveData.load("polish-mute").muted).toBe(true);

    const again = SaveData.load("polish-mute");
    again.setMuted(false);
    again.save();
    expect(SaveData.load("polish-mute").muted).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// reduced motion
// ---------------------------------------------------------------------------

describe("reduced motion", () => {
  afterEach(() => setMotionReduced(false));

  it("MOTION, SHAKE and GRAIN start OFF when the OS asks and the player has not chosen", () => {
    const save = new SaveData("polish-os");
    for (const flag of MOTION_EFFECTS) expect(save.effectEnabled(flag, true)).toBe(false);
    // The heavy-but-not-motion switches are unaffected.
    expect(save.effectEnabled("bloom", true)).toBe(true);
    expect(save.effectEnabled("scanlines", true)).toBe(true);
  });

  it("everything starts ON when the OS does not ask", () => {
    const save = new SaveData("polish-os2");
    for (const flag of [...MOTION_EFFECTS, "bloom", "scanlines"]) {
      expect(save.effectEnabled(flag)).toBe(true);
      expect(save.effectEnabled(flag, false)).toBe(true);
    }
  });

  it("the player's own choice always wins, in both directions", () => {
    installStorage(new MemoryStorage());
    try {
      const save = new SaveData("polish-choice");
      save.setEffect("motion", true); // switched on despite the OS setting
      save.setEffect("shake", false); // switched off with the OS setting off
      save.save();

      const back = SaveData.load("polish-choice");
      expect(back.effectEnabled("motion", true)).toBe(true);
      expect(back.effectEnabled("shake", false)).toBe(false);
      // Not chosen yet: still follows the OS.
      expect(back.effectEnabled("grain", true)).toBe(false);
    } finally {
      restoreStorage();
    }
  });

  it("MOTION off holds every glow still instead of pulsing", () => {
    const samples = [0, 0.7, 1.9, 3.3, 8.1].map((t) => pulse(t, 2));
    expect(new Set(samples).size).toBeGreaterThan(1); // moving by default

    setMotionReduced(true);
    expect(isMotionReduced()).toBe(true);
    const still = [0, 0.7, 1.9, 3.3, 8.1].map((t) => pulse(t, 2));
    expect(new Set(still).size).toBe(1);
    // The static glow is kept, not blacked out.
    expect(still[0]).toBeGreaterThan(0.3);
    expect(still[0]).toBeLessThanOrEqual(1);

    setMotionReduced(false);
    expect(pulse(0.7, 2)).toBe(samples[1]);
  });
});
