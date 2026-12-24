/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type {} from "@vitest/browser-playwright";
import { cdp } from "vitest/browser";

export class SlowDoubleClick {
  private readonly x: number;
  private readonly y: number;

  private constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
  }

  public static async onAsync(element: Element, beforeLastRelease: () => void): Promise<void> {
    element.scrollIntoView({ block: "nearest" });
    const bounds = element.getBoundingClientRect();
    const frame = window.frameElement?.getBoundingClientRect() ?? new DOMRect(0, 0, window.innerWidth, window.innerHeight);
    const scale = frame.width / window.innerWidth;
    const pointer = new SlowDoubleClick(frame.left + (bounds.left + bounds.width / 2) * scale, frame.top + (bounds.top + bounds.height / 2) * scale);
    await pointer.sendAsync("mousePressed", 1);
    await pointer.sendAsync("mouseReleased", 1);
    await pointer.sendAsync("mousePressed", 2);
    beforeLastRelease();
    await pointer.sendAsync("mouseReleased", 2);
  }

  private async sendAsync(type: "mousePressed" | "mouseReleased", clickCount: number): Promise<void> {
    await cdp().send("Input.dispatchMouseEvent", { type, x: this.x, y: this.y, button: "left", clickCount });
  }
}
