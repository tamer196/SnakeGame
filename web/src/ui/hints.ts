/**
 * Input-aware copy: the hint lines follow the last input the player used.
 *
 * Pure data and a pure function, so the wording is testable without a GPU.
 * Copy is the UX spec's (section 3 and section 6), all uppercase like the game.
 */

export type InputKind = "mouse" | "touch" | "keyboard";

/** Footer line on the title screen. */
export const FOOTER_HINT: Record<InputKind, string> = {
  mouse: "MOUSE STEERS  ·  RIGHT-CLICK BOOSTS  ·  ENTER PLAYS",
  touch: "DRAG TO STEER  ·  TAP WITH A SECOND FINGER TO BOOST",
  keyboard: "ARROWS CHOOSE  ·  ENTER SELECTS  ·  ESC BACK",
};

/** The pause overlay's three lines: how to steer, how to boost, how to resume. */
export function pauseHints(kind: InputKind): readonly [string, string, string] {
  const resume = "ESC OR P RESUMES  ·  M TOGGLES SOUND";
  switch (kind) {
    case "touch":
      // No Esc, P or M on a phone: the buttons above do all three jobs.
      return [
        "MOVE   drag to steer",
        "BOOST  tap with a second finger",
        "TAP RESUME TO KEEP PLAYING  ·  TAP SOUND TO MUTE",
      ];
    case "keyboard":
      return ["MOVE   steer with the mouse or touch", "BOOST  right mouse button or a second finger", resume];
    default:
      return ["MOVE   steer with the mouse", "BOOST  hold the right mouse button", resume];
  }
}

/** First-touch-round coach line, near the bottom of the arena. */
export const COACH_PRIMARY = "DRAG ANYWHERE TO STEER";
export const COACH_SECONDARY = "Tap with a second finger to boost";

/** Seconds of steering after which the coach line has done its job. */
export const COACH_STEER_SECONDS = 3;
/** The last second of that window is the fade-out. */
const COACH_FADE_SECONDS = 1;

/** Opacity of the coach line after `steered` seconds of steering: 1, then 0. */
export function coachAlpha(steered: number): number {
  const left = COACH_STEER_SECONDS - steered;
  if (left <= 0) return 0;
  return Math.min(1, left / COACH_FADE_SECONDS);
}

/** Toast above RESUME after an automatic pause. */
export const AUTO_PAUSE_TOAST = "PAUSED  ·  TAB WAS HIDDEN";

// ---------------------------------------------------------------------------
// The rest of the screens a touch player can reach (PORT-59). Every function is
// keyed on the last input, so a phone never reads "click", "mouse" or "Esc".
// ---------------------------------------------------------------------------

/** Level Select: the call to action under the detail panel. */
export function levelCta(kind: InputKind): string {
  switch (kind) {
    case "touch":
      return "TAP THE CARD TO PLAY";
    case "keyboard":
      return "ENTER PLAYS THE CARD";
    default:
      return "CLICK THE CARD TO PLAY";
  }
}

/**
 * Level Select's briefing line. Only level 1 names an input device, and its
 * `hint` names a mouse; a touch device (or a keyboard-only desktop that has no
 * mouse to steer with) reads the touch rewrite when the level has one.
 */
export function levelBriefing(
  level: { readonly hint: string; readonly hintTouch: string | null },
  scheme: string,
): string {
  return scheme === "mouse" ? level.hint : (level.hintTouch ?? level.hint);
}

/** Mode Select footer: what a card tap or key press does. */
export function modeFooter(kind: InputKind): string {
  switch (kind) {
    case "touch":
      return "TAP A CARD TO PLAY  ·  TAP A DIFFICULTY TO CHANGE IT";
    case "keyboard":
      // Tab / Shift+Tab and Up / Down walk the focus, Left / Right step the
      // difficulty, Enter acts on the focused item (STORY until focus shows).
      return "TAB/UP/DOWN MOVE  ·  LEFT/RIGHT DIFFICULTY  ·  ENTER ACTS  ·  F FREE PLAY";
    default:
      return "CLICK A CARD TO PLAY  -  CLICK A DIFFICULTY TO CHANGE IT  -  ESC GOES BACK";
  }
}

/** Story card: how to reveal the next line. */
export function storyReveal(kind: InputKind): string {
  switch (kind) {
    case "touch":
      return "TAP TO REVEAL";
    case "keyboard":
      return "ENTER TO REVEAL  ·  ESC SKIPS";
    default:
      return "CLICK TO REVEAL";
  }
}

/** Settings' preview caption when no switch is hovered or focused. */
export function settingsPreviewHint(kind: InputKind): string {
  switch (kind) {
    case "touch":
      return "Flip a switch and the strip above shows it live.";
    case "keyboard":
      return "Move to a switch to see what it does - the strip above shows it live.";
    default:
      return "Hover a switch to see what it does - the strip above shows it live.";
  }
}

/** Settings' display-mode description. F11 is a desktop key, so a phone does not read it. */
export function settingsDisplayDesc(kind: InputKind): string {
  return kind === "touch"
    ? "How the game fills your screen."
    : "How the game fills your screen.  F11 toggles fullscreen anywhere in the game.";
}

/** Whether Settings shows its "F11  FULLSCREEN" chip. */
export function showsF11Hint(kind: InputKind): boolean {
  return kind !== "touch";
}

/** The tagline under the title. The brand line names the mouse; a phone reads touch. */
export function subtitleFor(kind: InputKind, base: string): string {
  return kind === "touch" ? base.replace(/mouse-driven/i, "touch-driven") : base;
}
