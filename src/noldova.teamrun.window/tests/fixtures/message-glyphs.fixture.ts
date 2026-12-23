/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

export class MessageGlyphs {
  public static textGapOf(message: Element): number {
    return Number.parseFloat(getComputedStyle(message).getPropertyValue("--nol-message-text-gap"));
  }

  public static lookIn(element: Element, name: string): number {
    const probe = document.createElement("div");
    probe.style.cssText = `position:absolute;height:var(--nol-${name})`;
    element.append(probe);
    const height = probe.getBoundingClientRect().height;
    probe.remove();
    return height;
  }

  public static capOf(element: Element): number {
    const probe = document.createElement("span");
    probe.style.display = "inline-block";
    probe.style.setProperty("text-box", "trim-both cap alphabetic");
    probe.textContent = "H";
    element.append(probe);
    const cap = probe.getBoundingClientRect().height;
    probe.remove();
    return cap;
  }

  public static capsTopOf(element: Element): number {
    const box = element.getBoundingClientRect();
    return box.top + (box.height - MessageGlyphs.capOf(element)) / 2;
  }

  public static capsBottomOf(element: Element): number {
    const box = element.getBoundingClientRect();
    return box.bottom - (box.height - MessageGlyphs.capOf(element)) / 2;
  }

  public static capsMiddleOf(element: Element): number {
    return (MessageGlyphs.capsTopOf(element) + MessageGlyphs.capsBottomOf(element)) / 2;
  }

  public static footerRowBottomOf(footer: Element): number {
    const box = footer.getBoundingClientRect();
    return box.bottom + (AppearanceFixture.measureLook("icon-button-target") - box.height) / 2;
  }
}
