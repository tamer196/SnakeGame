/**
 * PORT-64 / FR-21: the PORTFOLIO and CODE cross-links.
 *
 * Runs without a GPU or a browser, like polish.spec.ts: the targets, the way
 * each one opens, the touch geometry, the hidden `<a>` mirror and the spoken
 * names are all plain data and functions. The scenes only wire them up; the
 * real-browser flows are in e2e/crosslinks.e2e.ts.
 */

import { describe, expect, it, vi } from "vitest";

import * as C from "../src/core/config";
import { announceFocus, focusMessage, resetAnnounce } from "../src/ui/announce";
import type { Button } from "../src/ui/Button";
import {
  CODE_URL,
  CROSS_LINKS,
  LINK_HIT_MIN,
  NEW_TAB_CAPTION,
  PILL_GAP,
  PILL_H,
  PORTFOLIO_URL,
  layoutLinks,
  linkAccessibleName,
  linkData,
  linkFromData,
  openLink,
  pillLabel,
  type LinkEnv,
} from "../src/ui/crossLinks";
import { ANCHORS_ID, mountLinkAnchors, unmountLinkAnchors } from "../src/ui/linkAnchors";

function fakeEnv() {
  const assign = vi.fn();
  const open = vi.fn();
  const env: LinkEnv = { location: { assign }, open };
  return { env, assign, open };
}

// ---------------------------------------------------------------------------
// targets and copy
// ---------------------------------------------------------------------------

describe("cross-link targets and copy (UX spec sections 5 and 10)", () => {
  it("points at the portfolio and at the code repository", () => {
    expect(PORTFOLIO_URL).toBe("https://tamer196.github.io/");
    expect(CODE_URL).toBe("https://github.com/tamer196/SnakeGame");
    expect(CROSS_LINKS.map((l) => l.url)).toEqual([PORTFOLIO_URL, CODE_URL]);
  });

  it("reads '<- PORTFOLIO' and '</> CODE' on the title screen", () => {
    expect(CROSS_LINKS.map((l) => pillLabel(l, "same-tab"))).toEqual([
      "← PORTFOLIO",
      "</> CODE",
    ]);
  });

  it("adds the new-tab arrow on the pause overlay, with its caption", () => {
    expect(CROSS_LINKS.map((l) => pillLabel(l, "new-tab"))).toEqual([
      "← PORTFOLIO ↗",
      "</> CODE ↗",
    ]);
    expect(NEW_TAB_CAPTION).toBe("OPENS IN A NEW TAB");
  });

  it("only talks to the two known hosts: no third-party URL anywhere (NFR-PRIV-4)", () => {
    for (const l of CROSS_LINKS) {
      const u = new URL(l.url);
      expect(u.protocol).toBe("https:");
      expect(["tamer196.github.io", "github.com"]).toContain(u.hostname);
    }
  });

  it("round-trips a link through its Button payload, and rejects anything else", () => {
    for (const l of CROSS_LINKS) expect(linkFromData(linkData(l.id))).toBe(l);
    for (const other of ["play", "link:", "link:nope", "", null, undefined, 3, {}]) {
      expect(linkFromData(other)).toBeNull();
    }
  });
});

// ---------------------------------------------------------------------------
// opening
// ---------------------------------------------------------------------------

describe("openLink", () => {
  it("title screen: same tab, through location.assign, never a new window", () => {
    for (const l of CROSS_LINKS) {
      const { env, assign, open } = fakeEnv();
      openLink(l.url, "same-tab", env);
      expect(assign).toHaveBeenCalledExactlyOnceWith(l.url);
      expect(open).not.toHaveBeenCalled();
    }
  });

  it("pause overlay: a new tab with noopener, and this page is left alone", () => {
    for (const l of CROSS_LINKS) {
      const { env, assign, open } = fakeEnv();
      openLink(l.url, "new-tab", env);
      expect(open).toHaveBeenCalledExactlyOnceWith(l.url, "_blank", "noopener");
      expect(assign).not.toHaveBeenCalled();
    }
  });
});

// ---------------------------------------------------------------------------
// touch geometry (UX spec section 9)
// ---------------------------------------------------------------------------

describe("pill geometry", () => {
  const title = layoutLinks("same-tab", "right", C.WINDOW_W - 22, 626);
  const pause = layoutLinks("new-tab", "center", C.WINDOW_W * 0.5, 574);

  it("draws the pills 48 design px tall", () => {
    for (const row of [title, pause]) for (const s of row) expect(s.rect.h).toBe(PILL_H);
    expect(PILL_H).toBe(48);
  });

  it("gives every pill a hit area of at least 82 design px (44 CSS px at the 0.54 phone scale), both ways", () => {
    for (const row of [title, pause]) {
      for (const s of row) {
        expect(s.hit.w).toBeGreaterThanOrEqual(LINK_HIT_MIN);
        expect(s.hit.h).toBeGreaterThanOrEqual(LINK_HIT_MIN);
        // 82 design px x 0.54 is just over 44 CSS px.
        expect(s.hit.h * 0.54).toBeGreaterThanOrEqual(44);
      }
    }
  });

  it("keeps the drawn pill inside its hit area, centred vertically", () => {
    for (const row of [title, pause]) {
      for (const { rect, hit } of row) {
        expect(hit.x).toBeLessThanOrEqual(rect.x);
        expect(hit.x + hit.w).toBeGreaterThanOrEqual(rect.x + rect.w);
        expect(rect.y - hit.y).toBe(hit.y + hit.h - (rect.y + rect.h));
      }
    }
  });

  it("never lets the two hit areas overlap, and keeps the gap between the pills", () => {
    for (const [a, b] of [title, pause]) {
      expect(a!.hit.x + a!.hit.w).toBeLessThanOrEqual(b!.hit.x);
      expect(b!.rect.x - (a!.rect.x + a!.rect.w)).toBe(PILL_GAP);
    }
  });

  it("title: hangs from the bottom-right corner and stops above the version line", () => {
    const last = title[1];
    expect(last.rect.x + last.rect.w).toBe(C.WINDOW_W - 22);
    // The version label is placed at WINDOW_H - 26; the hit area ends before it.
    for (const s of title) expect(s.hit.y + s.hit.h).toBeLessThanOrEqual(C.WINDOW_H - 26);
  });

  it("pause: is centred, and fits inside the 470 px panel", () => {
    const [a, b] = pause;
    const left = a.rect.x;
    const right = b.rect.x + b.rect.w;
    expect((left + right) / 2).toBeCloseTo(C.WINDOW_W / 2, 5);
    expect(right - left).toBeLessThan(470 - 2 * 24);
  });

  it("moves with the panel's intro slide: same layout, a different top", () => {
    const moved = layoutLinks("new-tab", "center", C.WINDOW_W * 0.5, 574 + 46);
    expect(moved[0].rect.x).toBe(pause[0].rect.x);
    expect(moved[0].rect.y - pause[0].rect.y).toBe(46);
    expect(moved[0].hit.y - pause[0].hit.y).toBe(46);
  });
});

// ---------------------------------------------------------------------------
// the hidden <a> mirror (UX spec section 4)
// ---------------------------------------------------------------------------

/** Just enough DOM to build, find and remove the mirror. */
class FakeEl {
  id = "";
  className = "";
  href = "";
  target = "";
  rel = "";
  textContent = "";
  tag: string;
  dataset: Record<string, string> = {};
  attrs: Record<string, string> = {};
  children: FakeEl[] = [];
  parent: FakeEl | null = null;
  constructor(tag: string) {
    this.tag = tag;
  }
  setAttribute(k: string, v: string): void {
    this.attrs[k] = v;
  }
  append(...els: FakeEl[]): void {
    for (const e of els) {
      e.parent = this;
      this.children.push(e);
    }
  }
  remove(): void {
    if (!this.parent) return;
    this.parent.children = this.parent.children.filter((c) => c !== this);
    this.parent = null;
  }
}

function fakeDoc() {
  const body = new FakeEl("body");
  const doc = {
    body,
    createElement: (tag: string) => new FakeEl(tag),
    getElementById: (id: string) => body.children.find((c) => c.id === id) ?? null,
  };
  return { doc: doc as unknown as Document, body };
}

describe("hidden link mirror for assistive technology", () => {
  it("adds a real <nav> with one real <a> per link, hidden with .sr-only", () => {
    const { doc, body } = fakeDoc();
    mountLinkAnchors("same-tab", doc);
    const nav = body.children.find((c) => c.id === ANCHORS_ID)!;
    expect(nav.tag).toBe("nav");
    expect(nav.className).toBe("sr-only");
    expect(nav.children.map((a) => [a.tag, a.href])).toEqual([
      ["a", PORTFOLIO_URL],
      ["a", CODE_URL],
    ]);
    expect(nav.children.map((a) => a.textContent)).toEqual(["Portfolio", "Code"]);
  });

  it("title screen: the anchors navigate in the same tab", () => {
    const { doc, body } = fakeDoc();
    mountLinkAnchors("same-tab", doc);
    for (const a of body.children[0]!.children) {
      expect(a.target).toBe("");
      expect(a.rel).toBe("");
    }
  });

  it("pause overlay: the anchors open a new tab with rel=noopener, and say so", () => {
    const { doc, body } = fakeDoc();
    mountLinkAnchors("new-tab", doc);
    const anchors = body.children[0]!.children;
    for (const a of anchors) {
      expect(a.target).toBe("_blank");
      expect(a.rel).toBe("noopener");
    }
    expect(anchors.map((a) => a.textContent)).toEqual([
      "Portfolio (opens in a new tab)",
      "Code (opens in a new tab)",
    ]);
  });

  it("mounting twice with the same mode keeps one mirror; a new mode replaces it", () => {
    const { doc, body } = fakeDoc();
    mountLinkAnchors("new-tab", doc);
    mountLinkAnchors("new-tab", doc);
    expect(body.children).toHaveLength(1);
    mountLinkAnchors("same-tab", doc);
    expect(body.children).toHaveLength(1);
    expect(body.children[0]!.dataset["mode"]).toBe("same-tab");
  });

  it("is gone during play: unmount removes it, and unmounting twice is harmless", () => {
    const { doc, body } = fakeDoc();
    mountLinkAnchors("same-tab", doc);
    unmountLinkAnchors(doc);
    expect(body.children).toHaveLength(0);
    expect(() => unmountLinkAnchors(doc)).not.toThrow();
  });

  it("is a no-op without a DOM (headless runs)", () => {
    expect(() => mountLinkAnchors("same-tab")).not.toThrow();
    expect(() => unmountLinkAnchors()).not.toThrow();
  });
});

// ---------------------------------------------------------------------------
// what a screen reader hears from the menu focus
// ---------------------------------------------------------------------------

describe("spoken names", () => {
  it("announces a link as a link, with its position in the menu", () => {
    expect(focusMessage("Portfolio", 4, 6, "link")).toBe("Portfolio, link, 5 of 6");
    // Buttons are unchanged.
    expect(focusMessage("PLAY", 0, 4)).toBe("Play, button, 1 of 4");
  });

  it("names the link from its a11y data, not from the arrow glyph in the pill", () => {
    const region = { textContent: "" };
    const saved = Object.getOwnPropertyDescriptor(globalThis, "document");
    Object.defineProperty(globalThis, "document", {
      value: { getElementById: (id: string) => (id === "a11y-live" ? region : null) },
      configurable: true,
    });
    try {
      resetAnnounce();
      const pill = {
        getLabel: () => pillLabel(CROSS_LINKS[0]!, "new-tab"),
        a11y: { name: linkAccessibleName(CROSS_LINKS[0]!, "new-tab"), role: "link" as const },
      } as unknown as Button;
      const play = { getLabel: () => "PLAY", a11y: null } as unknown as Button;
      announceFocus([play, pill], 1);
      expect(region.textContent).toBe("Portfolio (opens in a new tab), link, 2 of 2");
      announceFocus([play, pill], 0);
      expect(region.textContent).toBe("Play, button, 1 of 2");
    } finally {
      if (saved) Object.defineProperty(globalThis, "document", saved);
      else Reflect.deleteProperty(globalThis, "document");
      resetAnnounce();
    }
  });
});
