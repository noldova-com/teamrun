/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type {} from "@vitest/browser-playwright";
import { cdp } from "vitest/browser";

import type { HistoryView } from "./history-view.fixture";
import { Wait } from "./wait.fixture";

export class StepsPointer {
  private static readonly seen: CheckVisibilityOptions = { visibilityProperty: true, opacityProperty: true };

  public constructor(private readonly view: HistoryView) {
  }

  public static isSeen(element: Element): boolean {
    return element.checkVisibility(StepsPointer.seen);
  }

  public async clickAsync(button: HTMLElement): Promise<void> {
    button.scrollIntoView({ block: "nearest" });
    await Promise.all(StepsPointer.send(button, ["mouseMoved"]));
    await Wait.until(() => expect(StepsPointer.isSeen(button), button.className).toBe(true));
    await this.clickAllAsync([button]);
  }

  public async clickAllAsync(buttons: readonly HTMLElement[]): Promise<void> {
    const hits: (Element | null)[] = [];
    const note = (event: Event): void => void hits.push(event.target instanceof Element ? event.target.closest("button") : null);
    document.addEventListener("click", note, true);
    try {
      await Promise.all(buttons.flatMap(t => StepsPointer.send(t, ["mousePressed", "mouseReleased"])));
      await this.view.settleAsync();
      expect(hits.map((t, index) => t === buttons[index] ? "its own control" : `${t?.className ?? "no button"}, not ${buttons[index]?.className ?? "nothing"}`))
        .toEqual(buttons.map(() => "its own control"));
    }
    finally {
      document.removeEventListener("click", note, true);
    }
  }

  private static send(button: HTMLElement, types: readonly ("mouseMoved" | "mousePressed" | "mouseReleased")[]): readonly Promise<unknown>[] {
    const place = button.getBoundingClientRect();
    const frame = window.frameElement?.getBoundingClientRect() ?? new DOMRect(0, 0, window.innerWidth, window.innerHeight);
    const scale = frame.width / window.innerWidth;
    const at = { x: frame.left + (place.left + place.width / 2) * scale, y: frame.top + (place.top + place.height / 2) * scale };
    return types.map(type => cdp().send("Input.dispatchMouseEvent", { ...at, type, ...type === "mouseMoved" ? {} : { button: "left", clickCount: 1 } }));
  }
}
