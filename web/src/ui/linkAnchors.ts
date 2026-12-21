/**
 * The visually hidden DOM mirror of the two cross-links (UX spec section 4).
 *
 * The game is a canvas, so assistive technology sees none of its pills. While
 * the title screen or the pause overlay is up, a real `<nav>` of real `<a>`
 * elements sits in the page, hidden with `.sr-only`, so a screen reader can
 * reach and activate them like any other link. The browser handles the click
 * itself: the title screen's links navigate in the same tab, the pause overlay's
 * open a new tab with `rel="noopener"`.
 *
 * It exists only while one of those two scenes is up: during play there is
 * nothing to reach and nothing drawn (System Design section 6).
 */

import { CROSS_LINKS, linkAccessibleName, type LinkMode } from "./crossLinks";

export const ANCHORS_ID = "xlinks";

/** Add (or switch) the mirror. A repeat call with the same mode changes nothing. */
export function mountLinkAnchors(mode: LinkMode, doc: Document | undefined = defaultDoc()): void {
  if (!doc) return;
  const existing = doc.getElementById(ANCHORS_ID);
  if (existing?.dataset["mode"] === mode) return;
  existing?.remove();

  const nav = doc.createElement("nav");
  nav.id = ANCHORS_ID;
  nav.className = "sr-only";
  nav.dataset["mode"] = mode;
  nav.setAttribute("aria-label", "Portfolio and code");
  for (const link of CROSS_LINKS) {
    const a = doc.createElement("a");
    a.href = link.url;
    a.dataset["link"] = link.id;
    a.textContent = linkAccessibleName(link, mode);
    if (mode === "new-tab") {
      a.target = "_blank";
      a.rel = "noopener";
    }
    nav.append(a);
  }
  doc.body.append(nav);
}

/** Take the mirror out of the page. Harmless when it is not there. */
export function unmountLinkAnchors(doc: Document | undefined = defaultDoc()): void {
  doc?.getElementById(ANCHORS_ID)?.remove();
}

function defaultDoc(): Document | undefined {
  return typeof document === "undefined" ? undefined : document;
}
