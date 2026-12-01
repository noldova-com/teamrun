/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Page } from "playwright/test";

export class SavedLayout {
  private static readonly VIEW_PREFIX: string = "view/";

  public static async readAsync(page: Page): Promise<unknown> {
    const read: unknown = await page.evaluate(() => window.desktop.readLayout());
    return read instanceof Object && "payload" in read ? read.payload : null;
  }

  public static tabsAdded(layout: unknown, after: string, views: readonly string[]): number {
    if (!(layout instanceof Object))
      return 0;
    const list: unknown[] | null = Array.isArray(layout) ? layout : null;
    let count = (list ?? Object.values(layout)).reduce<number>((sum, t) => sum + SavedLayout.tabsAdded(t, after, views), 0);
    const index = list?.findIndex(t => SavedLayout.isTabOf(t, after)) ?? -1;
    if (!Object.isNull(list) && index >= 0) {
      const tab = JSON.stringify(list[index]);
      list.splice(index + 1, 0, ...views.map((t): unknown => JSON.parse(tab.replace(`"${after}"`, `"${t}"`)
        .replace(`"${SavedLayout.VIEW_PREFIX}${after}"`, `"${SavedLayout.VIEW_PREFIX}${t}"`))));
      count++;
    }
    return count;
  }

  private static isTabOf(value: unknown, view: string): boolean {
    return value instanceof Object && Object.values(value).some(t => t === view || t === `${SavedLayout.VIEW_PREFIX}${view}`);
  }
}
