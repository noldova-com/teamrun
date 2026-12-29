/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { ElectronApplication, Page } from "playwright/test";

export class DrawnFrames {
  private static readonly COUNTED: number = 500;
  private static readonly LIMIT: number = 10_000;

  private readonly application: ElectronApplication;
  private readonly limit: number;
  private left: number;

  public constructor(application: ElectronApplication, limit: number = DrawnFrames.LIMIT) {
    this.application = application;
    this.limit = limit;
    this.left = limit;
  }

  public async countAsync(page: Page): Promise<string> {
    const late = `not counted, as counting took over ${this.limit} ms for all windows`;
    if (this.left <= 0)
      return late;
    const began = performance.now();
    let timer: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([this.readAsync(page).catch((error: unknown) => String(error)), new Promise<string>(resolve => {
        timer = setTimeout(() => resolve(late), this.left);
      })]);
    }
    finally {
      clearTimeout(timer);
      this.left -= performance.now() - began;
    }
  }

  public static describe(before: string, after: string | null, isPictured: boolean): string {
    if (Object.isNull(after))
      return `without a picture: ${before}`;
    const picture = isPictured ? "its picture" : "a picture that failed";
    return `before ${picture}: ${before}\nafter ${picture}: ${after}`;
  }

  private async readAsync(page: Page): Promise<string> {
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
    const window = await this.readWindowAsync(page).catch(() => null);
    return JSON.stringify({ frames, window });
  }

  private async readWindowAsync(page: Page): Promise<object> {
    const window = await this.application.browserWindow(page);
    return window.evaluate(t => ({ isVisible: t.isVisible(), isMinimized: t.isMinimized(), isFocused: t.isFocused(), bounds: t.getBounds() }));
  }
}
