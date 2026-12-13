/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { userEvent } from "vitest/browser";

import { Wait } from "./wait.fixture";

export class HoverTooltip {
  private static readonly selector: string = ".cdk-overlay-container nol-tooltip";

  public static async readAsync(target: Element): Promise<string | null> {
    await userEvent.hover(target);
    try {
      await Wait.until(() => expect(document.querySelector(HoverTooltip.selector)).not.toBeNull());
      return document.querySelector(HoverTooltip.selector)?.textContent?.trim() ?? null;
    }
    finally {
      await userEvent.unhover(target);
      await Wait.until(() => expect(document.querySelector(HoverTooltip.selector)).toBeNull());
    }
  }
}
