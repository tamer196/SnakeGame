/**
 * Screen-reader announcements.
 *
 * The game is a canvas, so assistive technology sees nothing of its menus. A
 * visually hidden polite live region (`#a11y-live` in index.html) carries the
 * focused menu item and scene changes (UX spec section 4). A no-op without a
 * DOM, so headless tests need no stub.
 */

import type { Button } from "./Button";

let last = "";

/** Say `text` politely. Repeating the same text twice in a row is ignored. */
export function announce(text: string): void {
  if (typeof document === "undefined") return;
  const el = document.getElementById("a11y-live");
  if (!el || text === last) return;
  last = text;
  el.textContent = text;
}

/** Forget the last message, so the next identical one is spoken again. */
export function resetAnnounce(): void {
  last = "";
}

/** What a screen reader hears after a mute toggle (UX spec section 7). */
export function soundMessage(muted: boolean): string {
  return muted ? "SOUND: OFF" : "SOUND: ON";
}

/** "Play, button, 1 of 4" */
export function focusMessage(
  label: string,
  index: number,
  count: number,
  role: "button" | "link" = "button",
): string {
  const clean = label.replace(/\s+/g, " ").trim().toLowerCase();
  const name = clean.charAt(0).toUpperCase() + clean.slice(1);
  return `${name}, ${role}, ${index + 1} of ${count}`;
}

/** Announce one item by name: "Story mode, button, 1 of 7". */
export function announceItem(name: string, index: number, count: number): void {
  announce(focusMessage(name, index, count));
}

/** Announce the focused button of a scene's list. */
export function announceFocus(buttons: readonly Button[], index: number): void {
  const b = buttons[index];
  if (b) announce(focusMessage(b.a11y?.name ?? b.getLabel(), index, buttons.length, b.a11y?.role));
}
