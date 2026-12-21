/**
 * Cross-links back to the portfolio and to the code (FR-21, UX spec section 5).
 *
 * Pure data and pure functions, with no Pixi and no DOM requirement, so the
 * link targets, the way each one opens and the touch geometry are unit-testable
 * without a GPU. The Pixi pills live in `CrossLinkRow.ts`, the visually hidden
 * `<a>` mirror in `linkAnchors.ts`.
 *
 * - **Title screen:** same tab (`location.assign`). Nothing is at risk there.
 * - **Pause overlay:** new tab with `noopener`, so the round stays paused
 *   underneath and the opened page gets no handle on this window.
 * - Nothing is ever drawn during play (System Design section 6).
 */

import type { RectLike } from "./Button";

export type LinkId = "portfolio" | "code";
/** `same-tab` on the title screen, `new-tab` on the pause overlay. */
export type LinkMode = "same-tab" | "new-tab";

export const PORTFOLIO_URL = "https://tamer196.github.io/";
export const CODE_URL = "https://github.com/tamer196/SnakeGame";

export interface CrossLink {
  readonly id: LinkId;
  readonly url: string;
  /** Visible pill copy on the title screen (UX spec section 10, all uppercase). */
  readonly label: string;
  /** What a screen reader calls it. */
  readonly name: string;
}

export const CROSS_LINKS: readonly CrossLink[] = [
  { id: "portfolio", url: PORTFOLIO_URL, label: "← PORTFOLIO", name: "Portfolio" },
  { id: "code", url: CODE_URL, label: "</> CODE", name: "Code" },
];

/** Caption above the pills on the pause overlay. */
export const NEW_TAB_CAPTION = "OPENS IN A NEW TAB";

/** The `Button.data` payload of a link pill, so scenes can route it. */
export const LINK_DATA_PREFIX = "link:";

export function linkData(id: LinkId): string {
  return `${LINK_DATA_PREFIX}${id}`;
}

/** The link a `Button.data` payload names, or null when it is not a link. */
export function linkFromData(data: unknown): CrossLink | null {
  if (typeof data !== "string" || !data.startsWith(LINK_DATA_PREFIX)) return null;
  const id = data.slice(LINK_DATA_PREFIX.length);
  return CROSS_LINKS.find((l) => l.id === id) ?? null;
}

/** The pill's visible text: the pause overlay adds the new-tab arrow. */
export function pillLabel(link: CrossLink, mode: LinkMode): string {
  return mode === "new-tab" ? `${link.label} ↗` : link.label;
}

/** The accessible name of the link, including where it opens. */
export function linkAccessibleName(link: CrossLink, mode: LinkMode): string {
  return mode === "new-tab" ? `${link.name} (opens in a new tab)` : link.name;
}

// ---------------------------------------------------------------------------
// opening
// ---------------------------------------------------------------------------

/** The slice of `window` that opening a link needs, so tests can pass a fake. */
export interface LinkEnv {
  location: { assign(url: string): void };
  open(url: string, target: string, features: string): unknown;
}

/**
 * Open `url` the way `mode` says. A new tab never gets `opener`: the page we
 * link to is not ours and has no business holding a handle on the game.
 */
export function openLink(url: string, mode: LinkMode, env: LinkEnv = window): void {
  if (mode === "same-tab") env.location.assign(url);
  else env.open(url, "_blank", "noopener");
}

// ---------------------------------------------------------------------------
// geometry (design px, the 1280 x 720 space)
// ---------------------------------------------------------------------------

/** Pill height, from the spec. */
export const PILL_H = 48;
/** Gap between the two pills. */
export const PILL_GAP = 12;
/**
 * Minimum touch target in design px: 44 CSS px at the smallest phone scale of
 * about 0.54 (UX spec section 9). The pills are drawn 48 tall, so the hit area
 * grows the rest of the way.
 */
export const LINK_HIT_MIN = 82;

/** Pill widths per mode; the pause pills carry the extra arrow. */
const PILL_W: Record<LinkMode, readonly [number, number]> = {
  "same-tab": [196, 136],
  "new-tab": [224, 170],
};

export interface LinkSlot {
  readonly rect: RectLike;
  readonly hit: RectLike;
}

/**
 * Where the two pills sit. `align` is the x the row hangs from: its right edge
 * on the title screen, its centre on the pause panel. `top` is the drawn top.
 */
export function layoutLinks(
  mode: LinkMode,
  align: "right" | "center",
  x: number,
  top: number,
): readonly [LinkSlot, LinkSlot] {
  const [w0, w1] = PILL_W[mode];
  const total = w0 + PILL_GAP + w1;
  const left = align === "right" ? x - total : x - total * 0.5;
  const grow = Math.max(0, LINK_HIT_MIN - PILL_H);
  const slot = (px: number, w: number): LinkSlot => ({
    rect: { x: px, y: top, w, h: PILL_H },
    // Taller than the pill, never wider than it: the row's neighbours stay clear
    // and the two hit areas keep the gap between them.
    hit: {
      x: px,
      y: top - grow * 0.5,
      w: Math.max(w, LINK_HIT_MIN),
      h: PILL_H + grow,
    },
  });
  return [slot(left, w0), slot(left + w0 + PILL_GAP, w1)];
}
