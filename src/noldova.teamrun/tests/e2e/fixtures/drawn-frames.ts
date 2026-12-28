/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ElectronApplication, Page } from "playwright/test";

export class DrawnFrames {
  private static readonly COUNTED: number = 1_000;

  public static async readAsync(application: ElectronApplication, page: Page): Promise<string> {
    const frames = await page.evaluate(counted => new Promise<number>(resolve => {
      let drawn = 0;
      let next = 0;
      const draw = (): void => {
        drawn++;
        next = requestAnimationFrame(draw);
      };
      next = requestAnimationFrame(draw);
      setTimeout(() => {
        cancelAnimationFrame(next);
        resolve(drawn);
      }, counted);
    }), DrawnFrames.COUNTED);
    const window = await application.browserWindow(page);
    const state = await window.evaluate(t => ({ isVisible: t.isVisible(), isMinimized: t.isMinimized(), isFocused: t.isFocused(), bounds: t.getBounds() }));
    return JSON.stringify({ frames, ...state });
  }
}
