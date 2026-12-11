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
      return ["MOVE   drag to steer", "BOOST  tap with a second finger", resume];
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
