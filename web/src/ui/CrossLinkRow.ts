/**
 * The two ghost pills, "<- PORTFOLIO" and "</> CODE" (FR-21, UX spec section 5).
 *
 * One row per scene that shows them (title, pause). The row owns the buttons
 * and their geometry; the scene keeps them in its keyboard focus list, routes a
 * click or Enter to {@link activateLink}, and moves the row with `place`.
 *
 * The pills are drawn 48 design px tall, with a hit area grown to 82 so a thumb
 * lands (UX spec section 9); the focus ring and chevron are the shared ones.
 */

import { Container } from "pixi.js";

import type { Theme } from "../core/palette";
import type { FontBook } from "../gfx/fonts";
import { Button } from "./Button";
import {
  CROSS_LINKS,
  layoutLinks,
  linkAccessibleName,
  linkData,
  linkFromData,
  openLink,
  pillLabel,
  type LinkEnv,
  type LinkMode,
} from "./crossLinks";

export class CrossLinkRow {
  readonly root = new Container();
  readonly buttons: Button[] = [];
  readonly mode: LinkMode;

  private readonly align: "right" | "center";
  private readonly x: number;

  /**
   * `x` is the right edge of the row (`align: "right"`) or its centre
   * (`"center"`); `top` is where the pills sit until `place` moves them.
   */
  constructor(
    fonts: FontBook,
    mode: LinkMode,
    align: "right" | "center",
    x: number,
    top: number,
  ) {
    this.mode = mode;
    this.align = align;
    this.x = x;
    const slots = layoutLinks(mode, align, x, top);
    CROSS_LINKS.forEach((link, i) => {
      const slot = slots[i]!;
      const btn = new Button(fonts, slot.rect, pillLabel(link, mode), {
        style: "ghost",
        data: linkData(link.id),
        font: fonts.small,
        hitRect: slot.hit,
        a11y: { name: linkAccessibleName(link, mode), role: "link" },
      });
      this.buttons.push(btn);
      this.root.addChild(btn.root);
    });
  }

  /** Move the row so its pills' tops sit at `top`; the hit areas follow. */
  place(top: number): void {
    const slots = layoutLinks(this.mode, this.align, this.x, top);
    this.buttons.forEach((b, i) => {
      const slot = slots[i]!;
      b.rect.x = slot.rect.x;
      b.rect.y = slot.rect.y;
      const hit = b.state.hitRect;
      if (hit) {
        hit.x = slot.hit.x;
        hit.y = slot.hit.y;
      }
    });
  }

  draw(theme: Theme, t: number): void {
    for (const b of this.buttons) b.draw(theme, t);
  }
}

/**
 * Open the link a button's `data` names, the way `mode` says. Returns false
 * when `data` is not a link, so a scene can fall through to its own actions.
 */
export function activateLink(data: unknown, mode: LinkMode, env?: LinkEnv): boolean {
  const link = linkFromData(data);
  if (!link) return false;
  openLink(link.url, mode, env);
  return true;
}
