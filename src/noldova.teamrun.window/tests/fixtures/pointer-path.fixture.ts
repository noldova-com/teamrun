/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type {} from "@vitest/browser-playwright";
import { cdp } from "vitest/browser";

export class PointerPath {
  private x: number = 0;
  private y: number = 0;

  public async toAsync(x: number, y: number): Promise<void> {
    this.x = x;
    this.y = y;
    await this.sendAsync("mouseMoved");
  }

  public async pressAsync(): Promise<Element | null> {
    let pressed: Element | null = null;
    const note = (event: Event): void => {
      pressed = event.target instanceof Element ? event.target.closest("button") : null;
      event.stopImmediatePropagation();
    };
    window.addEventListener("click", note, { capture: true });
    try {
      await this.sendAsync("mousePressed");
      await this.sendAsync("mouseReleased");
    }
    finally {
      window.removeEventListener("click", note, { capture: true });
    }
    return pressed;
  }

  public hit(): Element | null {
    return document.elementFromPoint(this.x, this.y);
  }

  private async sendAsync(type: "mouseMoved" | "mousePressed" | "mouseReleased"): Promise<void> {
    const frame = window.frameElement?.getBoundingClientRect() ?? new DOMRect(0, 0, window.innerWidth, window.innerHeight);
    const scale = frame.width / window.innerWidth;
    await cdp().send("Input.dispatchMouseEvent", { type, x: frame.left + this.x * scale, y: frame.top + this.y * scale,
      ...type === "mouseMoved" ? {} : { button: "left", clickCount: 1 } });
  }
}
