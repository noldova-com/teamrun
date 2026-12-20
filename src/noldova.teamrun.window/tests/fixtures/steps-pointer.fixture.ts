/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type {} from "@vitest/browser-playwright";
import { cdp } from "vitest/browser";

import { DeferredResponse } from "./deferred-response.fixture";
import type { HistoryView } from "./history-view.fixture";
import { Wait } from "./wait.fixture";

export class StepsPointer {
  private static readonly seen: CheckVisibilityOptions = { visibilityProperty: true, opacityProperty: true };
  private readonly confirmations: Promise<unknown>[] = [];

  public constructor(private readonly view: HistoryView) {
  }

  public static isSeen(element: Element): boolean {
    return element.checkVisibility(StepsPointer.seen);
  }

  public async clickAsync(button: HTMLElement): Promise<void> {
    button.scrollIntoView({ block: "nearest" });
    await this.clickAllAsync([button]);
  }

  public async clickAllAsync(buttons: readonly HTMLElement[]): Promise<void> {
    const hits: string[] = [];
    const arrived = new DeferredResponse();
    const note = (event: Event): void => {
      const hit = event.target instanceof Element ? event.target.closest("button") : null;
      const button = buttons[hits.length];
      if (hit !== button)
        hits.push(`${hit?.className ?? "no button"}, not ${button?.className ?? "nothing"}`);
      else
        hits.push(StepsPointer.isSeen(button) ? "its own control" : `${button.className}, which isn't seen`);
      if (hits.length === buttons.length)
        arrived.resolve(null);
    };
    document.addEventListener("click", note, true);
    try {
      const confirmed = Promise.all(buttons.flatMap(t => StepsPointer.send(t)));
      this.confirmations.push(confirmed);
      await Promise.race([arrived.promise, confirmed]);
      await this.view.settleAsync();
      expect(hits).toEqual(buttons.map(() => "its own control"));
    }
    finally {
      document.removeEventListener("click", note, true);
    }
  }

  public async closeAsync(selector: string): Promise<void> {
    this.confirmations.push(...(["keyDown", "keyUp"] as const)
      .map(type => cdp().send("Input.dispatchKeyEvent", { type, key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 })));
    await Wait.until(() => expect(document.querySelectorAll(selector)).toHaveLength(0));
  }

  public async confirmAsync(): Promise<void> {
    await Promise.all(this.confirmations.splice(0));
  }

  private static send(button: HTMLElement): readonly Promise<unknown>[] {
    const place = button.getBoundingClientRect();
    const frame = window.frameElement?.getBoundingClientRect() ?? new DOMRect(0, 0, window.innerWidth, window.innerHeight);
    const scale = frame.width / window.innerWidth;
    const at = { x: frame.left + (place.left + place.width / 2) * scale, y: frame.top + (place.top + place.height / 2) * scale };
    return (["mouseMoved", "mousePressed", "mouseReleased"] as const)
      .map(type => cdp().send("Input.dispatchMouseEvent", { ...at, type, ...type === "mouseMoved" ? {} : { button: "left", clickCount: 1 } }));
  }
}
