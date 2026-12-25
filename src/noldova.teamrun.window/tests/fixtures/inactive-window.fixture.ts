/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MockInstance } from "vitest";

export class InactiveWindow {
  private static readonly partEvents: readonly string[] = ["focusin", "focusout", "focus", "blur"];
  private hasFocus: MockInstance<() => boolean> | null = null;
  private readonly silence: (event: Event) => void = (event: Event): void => {
    if (event.target instanceof Element)
      event.stopImmediatePropagation();
  };

  public leave(): void {
    this.hasFocus = vi.spyOn(document, "hasFocus").mockReturnValue(false);
    document.activeElement?.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    globalThis.dispatchEvent(new Event("blur"));
    InactiveWindow.partEvents.forEach(t => globalThis.addEventListener(t, this.silence, { capture: true }));
  }

  public return(): void {
    this.release();
    globalThis.dispatchEvent(new Event("focus"));
    document.activeElement?.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
  }

  public release(): void {
    InactiveWindow.partEvents.forEach(t => globalThis.removeEventListener(t, this.silence, { capture: true }));
    this.hasFocus?.mockRestore();
    this.hasFocus = null;
  }
}
